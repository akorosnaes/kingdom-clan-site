import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { getItem, insertItem, marshall, queryAll, scanAll, signRequest, unmarshall } from "../../netlify/lib/kb2/kb2.mjs";
import { TABLES, keyNames, tableSchema } from "../../netlify/lib/kb2/kb2-tables.mjs";

const realFetch = globalThis.fetch;
let calls = [];

// Answers each DynamoDB call with the next response; a response is { status?, body }.
function fakeDynamo(...responses){
  calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, target: opts.headers["x-amz-target"], body: JSON.parse(opts.body), headers: opts.headers });
    const next = responses.shift() ?? { body: {} };
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200 });
  };
}

beforeEach(() => {
  process.env.KB_AWS_ACCESS_KEY_ID = "AKIDEXAMPLE";
  process.env.KB_AWS_SECRET_ACCESS_KEY = "secret-example";
  process.env.KB_AWS_REGION = "us-east-1";
});
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const name of ["KB_AWS_ACCESS_KEY_ID", "KB_AWS_SECRET_ACCESS_KEY", "KB_AWS_REGION", "KB_ALLOW_WRITES"]) delete process.env[name];
});

// The expected signature was produced by AWS's own signer (@smithy/signature-v4) for this exact request
test("the signature matches the one AWS's signer gives for the same request", () => {
  const { url, headers } = signRequest({
    region: "us-east-1", accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
    target: "DynamoDB_20120810.GetItem", body: JSON.stringify({ TableName: "Members", Key: { discordId: { S: "123" } } }),
    now: new Date("2026-11-18T12:34:56.789Z"),
  });
  assert.equal(url, "https://dynamodb.us-east-1.amazonaws.com/");
  assert.equal(headers.authorization,
    "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20261118/us-east-1/dynamodb/aws4_request, " +
    "SignedHeaders=content-type;host;x-amz-date;x-amz-target, Signature=aaff1c321ba0714ef3bc9bcc3615faa40b0d3f06940f45b89ceccd20a8915f71");
  assert.equal(headers["x-amz-date"], "20261118T123456Z");
  assert.equal(headers.host, undefined);
});

test("values round-trip through DynamoDB's attribute format", () => {
  const row = { rsn: "Alpha", points: 12.5, frozen: false, note: null, tags: ["a", 1], nested: { kc: { zulrah: 3 } } };
  assert.deepEqual(unmarshall(marshall(row)), row);
  assert.deepEqual(marshall({ keep: 1, drop: undefined }), { M: { keep: { N: "1" } } });
  assert.throws(() => marshall(NaN), /cannot store the number NaN/);
  assert.deepEqual(unmarshall({ SS: ["a", "b"] }), ["a", "b"]);
  assert.deepEqual(unmarshall({ NS: ["1", "2"] }), [1, 2]);
  assert.deepEqual(unmarshall({ B: Buffer.from("hi").toString("base64") }), Buffer.from("hi"));
  assert.deepEqual(marshall(Buffer.from("hi")), { B: Buffer.from("hi").toString("base64") });
  assert.throws(() => marshall(new Date(0)), /cannot store a Date/);
  assert.throws(() => marshall(new Set(["a"])), /cannot store a Set/);
});

test("getItem reads one row by its key", async () => {
  fakeDynamo({ body: { Item: { discordId: { S: "1" }, rsn: { S: "Alpha" }, totalPoints: { N: "42" } } } });

  const row = await getItem("Members", { discordId: "1" });

  assert.deepEqual(row, { discordId: "1", rsn: "Alpha", totalPoints: 42 });
  assert.equal(calls[0].target, "DynamoDB_20120810.GetItem");
  assert.deepEqual(calls[0].body, { TableName: "Members", Key: { discordId: { S: "1" } } });
  assert.match(calls[0].headers.authorization, /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\//);
});

test("getItem returns null for a missing row and needs every key attribute", async () => {
  fakeDynamo({ body: {} });
  assert.equal(await getItem("Members", { discordId: "nobody" }), null);

  calls = [];
  await assert.rejects(getItem("EventSubmissions", { eventId: "e1" }), /eventId \+ submissionId; submissionId is missing/);
  assert.equal(calls.length, 0);
});

test("queryAll follows every page and matches a sort-key prefix", async () => {
  fakeDynamo(
    { body: { Items: [{ submissionId: { S: "u1#1" } }], LastEvaluatedKey: { eventId: { S: "e1" }, submissionId: { S: "u1#1" } } } },
    { body: { Items: [{ submissionId: { S: "u1#2" } }] } },
  );

  const rows = await queryAll("EventSubmissions", { value: "e1", sortPrefix: "u1#" });

  assert.deepEqual(rows.map(r => r.submissionId), ["u1#1", "u1#2"]);
  assert.deepEqual(calls[0].body, {
    TableName: "EventSubmissions", KeyConditionExpression: "#pk = :pk AND begins_with(#sk, :sk)",
    ExpressionAttributeNames: { "#pk": "eventId", "#sk": "submissionId" },
    ExpressionAttributeValues: { ":pk": { S: "e1" }, ":sk": { S: "u1#" } }, ScanIndexForward: true,
  });
  assert.deepEqual(calls[1].body.ExclusiveStartKey, { eventId: { S: "e1" }, submissionId: { S: "u1#1" } });
});

test("queryAll reads an index, newest first, and stops at the limit", async () => {
  fakeDynamo({ body: { Items: [{ approvalId: { S: "a" } }, { approvalId: { S: "b" } }], LastEvaluatedKey: { x: { S: "more" } } } });

  const rows = await queryAll("ApprovalRequests", { index: "StatusIndex", value: "PENDING", reverse: true, limit: 2 });

  assert.equal(rows.length, 2);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.Limit, 2);
  assert.equal(calls[0].body.IndexName, "StatusIndex");
  assert.equal(calls[0].body.ScanIndexForward, false);
  assert.deepEqual(calls[0].body.ExpressionAttributeNames, { "#pk": "status" });
});

test("scanAll reads every page of a table", async () => {
  fakeDynamo(
    { body: { Items: [{ gateName: { S: "a" } }], LastEvaluatedKey: { gateName: { S: "a" } } } },
    { body: { Items: [{ gateName: { S: "b" } }] } },
  );

  assert.deepEqual(await scanAll("FeatureGates"), [{ gateName: "a" }, { gateName: "b" }]);
  assert.equal(calls[1].target, "DynamoDB_20120810.Scan");
  assert.equal(calls[0].body.Limit, undefined);
});

test("unknown tables and indexes are refused before any request", async () => {
  fakeDynamo();
  await assert.rejects(scanAll("Secrets"), /Unknown KingdomBot table: Secrets/);
  await assert.rejects(scanAll("Members", { index: "Nope" }), /Members has no index named Nope/);
  await assert.rejects(scanAll("Members", { index: "constructor" }), /Members has no index named constructor/);
  await assert.rejects(queryAll("Members", { index: "toString", value: "a" }), /Members has no index named toString/);
  await assert.rejects(queryAll("Members", { index: "RSNIndex", value: "a", sortPrefix: "b" }), /RSNIndex has no sort key/);
  assert.equal(calls.length, 0);
});

test("a DynamoDB error is reported with its code", async () => {
  fakeDynamo({ status: 400, body: { __type: "com.amazonaws.dynamodb.v20120810#AccessDeniedException", message: "not authorized" } });

  await assert.rejects(getItem("Members", { discordId: "1" }), err => {
    assert.equal(err.code, "AccessDeniedException");
    assert.equal(err.message, "KingdomBot GetItem failed (AccessDeniedException: not authorized)");
    return true;
  });
});

test("nothing is sent until the AWS settings are configured", async () => {
  delete process.env.KB_AWS_SECRET_ACCESS_KEY;
  fakeDynamo();
  await assert.rejects(getItem("Members", { discordId: "1" }), /not set up/);
  assert.equal(calls.length, 0);
});

test("insertItem is off unless KB_ALLOW_WRITES is 1", async () => {
  fakeDynamo();
  await assert.rejects(insertItem("Waitlist", { discordId: "1", rsn: "Alpha" }), /turned off/);
  assert.equal(calls.length, 0);
});

test("insertItem adds a row with PartiQL INSERT, which cannot replace an existing key", async () => {
  process.env.KB_ALLOW_WRITES = "1";
  fakeDynamo({ body: {} });

  await insertItem("Waitlist", { discordId: "1", rsn: "Alpha", "it's": true, skipped: undefined });

  assert.equal(calls[0].target, "DynamoDB_20120810.ExecuteStatement");
  assert.deepEqual(calls[0].body, {
    Statement: `INSERT INTO "Waitlist" VALUE {'discordId': ?, 'rsn': ?, 'it''s': ?}`,
    Parameters: [{ S: "1" }, { S: "Alpha" }, { BOOL: true }],
  });
});

test("insertItem needs the full primary key and surfaces a duplicate key", async () => {
  process.env.KB_ALLOW_WRITES = "1";
  fakeDynamo({ status: 400, body: { __type: "com.amazonaws.dynamodb.v20120810#DuplicateItemException", message: "Duplicate primary key exists in table" } });

  await assert.rejects(insertItem("EventSubmissions", { eventId: "e1" }), /needs submissionId/);
  await assert.rejects(insertItem("Secrets", { id: "1" }), /Unknown KingdomBot table: Secrets/);
  await assert.rejects(insertItem("Waitlist", { discordId: "1" }), err => err.code === "DuplicateItemException");
});

test("every table and index has its keys", () => {
  for (const [name, schema] of Object.entries(TABLES)) {
    assert.ok(schema.partition.name, `${name} has a partition key`);
    for (const [index, keys] of Object.entries(schema.indexes)) assert.ok(keys.partition.name, `${name}.${index} has a partition key`);
  }
  assert.deepEqual(keyNames("Trials"), ["trialId", "entryId"]);
  assert.deepEqual(keyNames("Members"), ["discordId"]);
  assert.equal(tableSchema("Events").indexes.EventShortIdIndex.partition.type, "N");
  assert.throws(() => tableSchema("toString"), /Unknown KingdomBot table/);
});
