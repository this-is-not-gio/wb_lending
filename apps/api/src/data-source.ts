import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { ENTITIES, MIGRATIONS } from '@wb-lending/base';
import { databaseUrl } from './config';

export const makeDataSource = () =>
  new DataSource({ type: 'postgres', url: databaseUrl(), entities: ENTITIES, migrations: MIGRATIONS });
