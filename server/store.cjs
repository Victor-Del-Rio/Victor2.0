const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

function newAuction() {
  return { mode: 'preview', sessions: {}, lotIds: [], index: 0, round: null, results: {} };
}

function createStore(filename, hosting) {
  if (!hosting) {
    let current = fs.existsSync(filename) ? JSON.parse(fs.readFileSync(filename, 'utf8')) : newAuction();
    return {
      async run(operation) {
        const next = structuredClone(current);
        const result = operation(next);
        if (result.changed) {
          fs.writeFileSync(filename + '.tmp', JSON.stringify(next));
          fs.renameSync(filename + '.tmp', filename);
          current = next;
        }
        return result;
      },
    };
  }
  const { DynamoDBClient, GetItemCommand, PutItemCommand } = require('@aws-sdk/client-dynamodb');
  const client = new DynamoDBClient({ region: hosting.region });
  const Key = { id: { S: hosting.auctionId } };
  return {
    async run(operation) {
      for (let attempt = 0; attempt < 7; attempt++) {
        const { Item } = await client.send(new GetItemCommand({ TableName: hosting.table, Key, ConsistentRead: true }));
        const state = Item ? JSON.parse(Item.state.S) : newAuction();
        const result = operation(state);
        if (!result.changed) return result;
        const version = Number(Item?.version.N || 0) + 1;
        try {
          await client.send(new PutItemCommand({
            TableName: hosting.table,
            Item: { ...Key, state: { S: JSON.stringify(state) }, version: { N: String(version) } },
            ConditionExpression: Item ? '#version = :previous' : 'attribute_not_exists(id)',
            ...(Item && {
              ExpressionAttributeNames: { '#version': 'version' },
              ExpressionAttributeValues: { ':previous': Item.version },
            }),
          }));
          return result;
        } catch (error) {
          if (error.name !== 'ConditionalCheckFailedException') throw error;
          await delay(5 + Math.random() * 12 * (attempt + 1));
        }
      }
      throw Object.assign(new Error('The auction is busy. Please try again.'), { status: 409 });
    },
  };
}

async function loadPassword(hosting) {
  if (!hosting) return process.env.AUCTION_ADMIN_PASSWORD || randomUUID();
  const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');
  const client = new SecretsManagerClient({ region: hosting.region });
  const result = await client.send(new GetSecretValueCommand({ SecretId: hosting.secret }));
  if (!result.SecretString) throw new Error('The auctioneer secret is empty.');
  return result.SecretString;
}

module.exports = { createStore, loadPassword };
