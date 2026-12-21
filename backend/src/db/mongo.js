import dns from 'node:dns';
import mongoose from 'mongoose';
import { config } from '../config.js';

let isConnected = false;

function isSrvDnsError(err) {
  return (
    config.mongodbUri.startsWith('mongodb+srv://') &&
    (err?.syscall === 'querySrv' ||
      err?.syscall === 'queryTxt' ||
      /querySrv\s+(ECONNREFUSED|ENOTFOUND|ETIMEOUT|ESERVFAIL)/i.test(err?.message || ''))
  );
}

export async function connectMongo() {
  if (!config.mongodbUri) {
    return { connected: false, mode: 'json' };
  }

  if (mongoose.connection.readyState === 1) {
    isConnected = true;
    return { connected: true, mode: 'mongodb', dbName: mongoose.connection.name };
  }

  mongoose.set('strictQuery', true);

  const options = {
    serverSelectionTimeoutMS: 10000,
    autoIndex: true,
  };
  if (config.mongodbDbName) {
    options.dbName = config.mongodbDbName;
  }

  try {
    await mongoose.connect(config.mongodbUri, options);
  } catch (err) {
    if (!isSrvDnsError(err)) {
      throw err;
    }
    // Fallback for Windows/ISP resolvers that refuse Node c-ares SRV lookups
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    await mongoose.connect(config.mongodbUri, options);
  }

  isConnected = true;

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
  });
  mongoose.connection.on('reconnected', () => {
    isConnected = true;
  });

  return {
    connected: true,
    mode: 'mongodb',
    dbName: mongoose.connection.name,
  };
}

export function isMongoEnabled() {
  return Boolean(config.mongodbUri);
}

export function isMongoConnected() {
  return isConnected && mongoose.connection.readyState === 1;
}

export function getDbStatus() {
  if (!config.mongodbUri) {
    return { engine: 'json', connected: true };
  }
  return {
    engine: 'mongodb',
    connected: mongoose.connection.readyState === 1,
    dbName: mongoose.connection.name || null,
  };
}
