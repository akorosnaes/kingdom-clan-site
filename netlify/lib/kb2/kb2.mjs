// Read access to the KingdomBot DynamoDB tables as the bot's `kingdom-clan-site` IAM user, with no
// dependencies: requests are signed here with AWS Signature Version 4.
//
// Netlify environment variables (Site configuration > Environment variables):
//   KB_AWS_ACCESS_KEY_ID      access key of the kingdom-clan-site IAM user
//   KB_AWS_SECRET_ACCESS_KEY  its secret key
//   KB_AWS_REGION             region of the bot's tables, for example us-east-1
//   KB_ALLOW_WRITES           "1" lets insertItem run. Leave unset; the IAM user cannot write yet either.
//
// Rows hold private fields (Discord IDs, trial votes, bounty passwords). Handlers must return their own
// objects with only the public fields, never a raw row. See .claude/05-kingdombot-surface.md.
import { createHash, createHmac } from "node:crypto";
import { env } from "../auth.mjs";
import { keyNames, tableSchema } from "./kb2-tables.mjs";

const SERVICE = "dynamodb";
const TIMEOUT_MS = 5000;

export const configured = () => !!(env("KB_AWS_ACCESS_KEY_ID") && env("KB_AWS_SECRET_ACCESS_KEY") && env("KB_AWS_REGION"));

const sha256 = data => createHash("sha256").update(data).digest("hex");
const hmac = (key, data) => createHmac("sha256", key).update(data).digest();

// The URL and headers of a signed DynamoDB request. `host` is signed but left out of the returned headers,
// because fetch sets it from the URL.
export function signRequest({ region, accessKeyId, secretAccessKey, target, body, now = new Date() }){
  const host = `dynamodb.${region}.amazonaws.com`;
  const amzDate = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const headers = { "content-type": "application/x-amz-json-1.0", "x-amz-date": amzDate, "x-amz-target": target };
  const signed = { ...headers, host };
  const names = Object.keys(signed).sort();
  const canonical = ["POST", "/", "", ...names.map(n => `${n}:${signed[n]}`), "", names.join(";"), sha256(body)].join("\n");
  const scope = `${day}/${region}/${SERVICE}/aws4_request`;
  const key = [region, SERVICE, "aws4_request"].reduce(hmac, hmac("AWS4" + secretAccessKey, day));
  const signature = createHmac("sha256", key).update(["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n")).digest("hex");
  return {
    url: `https://${host}/`,
    headers: { ...headers, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}` },
  };
}

// A plain value as a DynamoDB attribute value. undefined fields are left out, like the bot's client does.
export function marshall(value){
  if (value === null || value === undefined) return { NULL: true };
  if (typeof value === "string") return { S: value };
  if (typeof value === "boolean") return { BOOL: value };
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError(`DynamoDB cannot store the number ${value}`);
    return { N: String(value) };
  }
  if (Array.isArray(value)) return { L: value.map(marshall) };
  if (Buffer.isBuffer(value)) return { B: value.toString("base64") };
  const proto = typeof value === "object" ? Object.getPrototypeOf(value) : undefined;
  if (proto === Object.prototype || proto === null) {
    return { M: Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, marshall(v)])) };
  }
  throw new TypeError(`DynamoDB cannot store a ${value?.constructor?.name || typeof value}`);
}

// A DynamoDB attribute value as a plain value. Sets come back as arrays and binary as a Buffer.
export function unmarshall(av){
  if ("S" in av) return av.S;
  if ("N" in av) return Number(av.N);
  if ("BOOL" in av) return av.BOOL;
  if ("NULL" in av) return null;
  if ("L" in av) return av.L.map(unmarshall);
  if ("M" in av) return fromItem(av.M);
  if ("SS" in av) return [...av.SS];
  if ("NS" in av) return av.NS.map(Number);
  if ("B" in av) return Buffer.from(av.B, "base64");
  if ("BS" in av) return av.BS.map(b => Buffer.from(b, "base64"));
  throw new TypeError(`Unknown DynamoDB attribute type: ${Object.keys(av).join(",")}`);
}

const fromItem = item => Object.fromEntries(Object.entries(item).map(([k, v]) => [k, unmarshall(v)]));

async function call(operation, payload){
  if (!configured()) throw new Error("KingdomBot data is not set up (KB_AWS_ACCESS_KEY_ID, KB_AWS_SECRET_ACCESS_KEY, KB_AWS_REGION).");
  const body = JSON.stringify(payload);
  const { url, headers } = signRequest({
    region: env("KB_AWS_REGION"), accessKeyId: env("KB_AWS_ACCESS_KEY_ID"), secretAccessKey: env("KB_AWS_SECRET_ACCESS_KEY"),
    target: `DynamoDB_20120810.${operation}`, body,
  });
  const res = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = String(out.__type || res.status).split("#").pop();
    throw Object.assign(new Error(`KingdomBot ${operation} failed (${code}${out.message ? `: ${out.message}` : ""})`), { code });
  }
  return out;
}

async function allPages(operation, request, limit){
  const rows = [];
  let start;
  do {
    const page = Number.isFinite(limit) ? { ...request, Limit: limit - rows.length } : request;
    const out = await call(operation, start ? { ...page, ExclusiveStartKey: start } : page);
    rows.push(...(out.Items || []).map(fromItem));
    start = out.LastEvaluatedKey;
  } while (start && rows.length < limit);
  return rows.slice(0, limit);
}

/** One row by its primary key (an object with the key attributes), or null. */
export async function getItem(table, key){
  const Key = Object.fromEntries(keyNames(table).map(name => {
    if (key?.[name] === undefined) throw new Error(`${table} rows are looked up by ${keyNames(table).join(" + ")}; ${name} is missing.`);
    return [name, marshall(key[name])];
  }));
  const out = await call("GetItem", { TableName: table, Key });
  return out.Item ? fromItem(out.Item) : null;
}

/**
 * Every row whose partition key equals `value`, on the table or on one of its indexes.
 * sortPrefix keeps rows whose sort key starts with it (EventSubmissions use "<discordId>#").
 * reverse returns them in descending sort-key order; limit stops after that many rows.
 */
export async function queryAll(table, { index, value, sortPrefix, reverse = false, limit = Infinity } = {}){
  const base = tableSchema(table);
  if (index && !Object.hasOwn(base.indexes, index)) throw new Error(`${table} has no index named ${index}.`);
  const schema = index ? base.indexes[index] : base;
  const names = { "#pk": schema.partition.name };
  const values = { ":pk": marshall(value) };
  let condition = "#pk = :pk";
  if (sortPrefix !== undefined) {
    if (!schema.sort) throw new Error(`${index || table} has no sort key to match a prefix on.`);
    names["#sk"] = schema.sort.name;
    values[":sk"] = marshall(sortPrefix);
    condition += " AND begins_with(#sk, :sk)";
  }
  return allPages("Query", {
    TableName: table, ...(index ? { IndexName: index } : {}),
    KeyConditionExpression: condition, ExpressionAttributeNames: names, ExpressionAttributeValues: values, ScanIndexForward: !reverse,
  }, limit);
}

/** Every row of a table (or index), reading all pages. A full scan costs one read per row, so cache the result. */
export async function scanAll(table, { index, limit = Infinity } = {}){
  const { indexes } = tableSchema(table);
  if (index && !Object.hasOwn(indexes, index)) throw new Error(`${table} has no index named ${index}.`);
  return allPages("Scan", { TableName: table, ...(index ? { IndexName: index } : {}) }, limit);
}

/**
 * Adds a new row with PartiQL INSERT, which DynamoDB rejects (error code DuplicateItemException) when a row
 * with the same primary key already exists, so a site write can never overwrite bot data.
 * Turned off: it needs KB_ALLOW_WRITES=1 here and the table in `siteInsertTables` in the bot's CDK stack.
 */
export async function insertItem(table, item){
  if (env("KB_ALLOW_WRITES") !== "1") throw new Error("Writes to KingdomBot data are turned off.");
  for (const name of keyNames(table)) {
    if (item?.[name] === undefined || item[name] === null || item[name] === "") throw new Error(`A new ${table} row needs ${name}.`);
  }
  const fields = Object.entries(item).filter(([, v]) => v !== undefined);
  const tuple = fields.map(([k]) => `'${k.replace(/'/g, "''")}': ?`).join(", ");
  await call("ExecuteStatement", { Statement: `INSERT INTO "${table}" VALUE {${tuple}}`, Parameters: fields.map(([, v]) => marshall(v)) });
}
