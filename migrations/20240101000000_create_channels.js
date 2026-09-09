exports.up = function(knex) {
  return knex.schema.createTable('channels', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('youtube_channel_id', 50).notNullable().unique();
    table.string('name', 255).notNullable();
    table.string('handle', 100);
    table.string('avatar_url', 500);
    table.string('banner_url', 500);
    table.text('description');
    table.integer('subscriber_count');
    table.enu('status', ['pending', 'approved', 'removed']).defaultTo('pending');
    table.timestamp('added_at').defaultTo(knex.fn.now());

    table.index('status');
    table.index('youtube_channel_id');
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('channels');
};
