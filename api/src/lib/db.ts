import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  DeleteCommand,
  QueryCommand,
  TransactWriteCommand,
  BatchWriteCommand,
} from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

export const T = () => {
  const t = process.env.TABLE_NAME;
  if (!t) throw new Error('TABLE_NAME not set');
  return t;
};

export type Item = Record<string, any> & { pk: string; sk: string };

export async function getItem(pk: string, sk: string): Promise<Item | undefined> {
  const r = await client.send(new GetCommand({ TableName: T(), Key: { pk, sk } }));
  return r.Item as Item | undefined;
}

export async function putItem(item: Item, condition?: string) {
  await client.send(new PutCommand({ TableName: T(), Item: item, ConditionExpression: condition }));
}

export async function delItem(pk: string, sk: string) {
  await client.send(new DeleteCommand({ TableName: T(), Key: { pk, sk } }));
}

export async function tx(items: any[]) {
  await client.send(new TransactWriteCommand({ TransactItems: items }));
}

interface QueryOpts {
  prefix?: string;
  from?: string;
  to?: string;
  limit?: number;
  forward?: boolean;
  startKey?: Record<string, any>;
  all?: boolean;
}

export async function query(pk: string, o: QueryOpts = {}): Promise<{ items: Item[]; next?: Record<string, any> }> {
  let cond = 'pk = :pk';
  const vals: Record<string, any> = { ':pk': pk };
  if (o.prefix) {
    cond += ' AND begins_with(sk, :p)';
    vals[':p'] = o.prefix;
  } else if (o.from && o.to) {
    cond += ' AND sk BETWEEN :a AND :b';
    vals[':a'] = o.from;
    vals[':b'] = o.to;
  }
  const items: Item[] = [];
  let startKey = o.startKey;
  for (;;) {
    const r = await client.send(
      new QueryCommand({
        TableName: T(),
        KeyConditionExpression: cond,
        ExpressionAttributeValues: vals,
        ScanIndexForward: o.forward ?? true,
        Limit: o.all ? undefined : o.limit,
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...((r.Items as Item[]) ?? []));
    startKey = r.LastEvaluatedKey;
    if (!o.all || !startKey) return { items, next: startKey };
  }
}

/** Delete every item under a partition key whose sort key starts with `prefix`. */
export async function deletePrefix(pk: string, prefix: string) {
  const { items } = await query(pk, { prefix, all: true });
  for (let i = 0; i < items.length; i += 25) {
    await client.send(
      new BatchWriteCommand({
        RequestItems: { [T()]: items.slice(i, i + 25).map((it) => ({ DeleteRequest: { Key: { pk: it.pk, sk: it.sk } } })) },
      }),
    );
  }
}

/** Delete every item under a partition key. */
export async function deleteAll(pk: string) {
  const { items } = await query(pk, { all: true });
  for (let i = 0; i < items.length; i += 25) {
    const chunk = items.slice(i, i + 25);
    await client.send(
      new BatchWriteCommand({
        RequestItems: {
          [T()]: chunk.map((it) => ({ DeleteRequest: { Key: { pk: it.pk, sk: it.sk } } })),
        },
      }),
    );
  }
}
