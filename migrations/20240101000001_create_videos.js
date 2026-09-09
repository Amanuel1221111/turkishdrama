exports.up = function(knex) {
  return knex.schema.createTable('videos', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('channel_id').notNullable().references('id').inTable('channels').onDelete('CASCADE');
    table.string('youtube_video_id', 20).notNullable().unique();
    table.string('title', 500).notNullable();
    table.string('thumbnail_url', 500);
    table.integer('duration_seconds');
    table.enu('type', ['video', 'short']).notNullable();
    table.bigInteger('view_count');
    table.bigInteger('like_count');
    table.bigInteger('comment_count');
    table.text('description');
    table.timestamp('published_at');
    table.boolean('is_live').defaultTo(false);
    table.boolean('is_upcoming').defaultTo(false);
    table.timestamp('last_synced_at').defaultTo(knex.fn.now());

    table.index('channel_id');
    table.index('type');
    table.index('is_live');
    table.index('published_at');
    table.index(['type', 'published_at']);
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('videos');
};
