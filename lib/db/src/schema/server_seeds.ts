import { pgTable, serial, varchar, integer, boolean, timestamp } from 'drizzle-orm/pg-core';

export const serverSeeds = pgTable('server_seeds', {
  id:             serial('id').primaryKey(),
  seed:           varchar('seed', { length: 64 }).notNull(),
  committedHash:  varchar('committed_hash', { length: 64 }).notNull(),
  chainIndex:     integer('chain_index').notNull().default(0),
  chainLength:    integer('chain_length').notNull().default(1000),
  isActive:       boolean('is_active').notNull().default(true),
  createdAt:      timestamp('created_at').notNull().defaultNow(),
  exhaustedAt:    timestamp('exhausted_at'),
});
