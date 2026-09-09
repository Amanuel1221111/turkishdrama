exports.up = function(knex) {
  return knex.schema.createTable('sync_logs', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('channel_id').references('id').inTable('channels').onDelete('CASCADE');
    table.timestamp('synced_at').defaultTo(knex.fn.now());
    table.integer('videos_found').defaultTo(0);
    table.integer('videos_synced').defaultTo(0);
    table.enu('status', ['success', 'error']).notNullable();
    table.string('error_message', 500);

    table.index('channel_id');
    table.index('synced_at');
    table.index('status');
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('sync_logs');
};
