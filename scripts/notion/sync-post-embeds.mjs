// Existing imported posts already have embeds. Check new public posts on each refresh.
export async function syncPostEmbeds(posts, token, request = fetch) {
  let added = 0;
  const errors = [];
  const headers = { Authorization: `Bearer ${token}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' };
  for (const post of posts) {
    if (post.imported || post.include !== '__YES__' || !post.postUrl) continue;
    const id = post.url.split('/').pop();
    try {
      let cursor;
      let found = false;
      do {
        const endpoint = `https://api.notion.com/v1/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${encodeURIComponent(cursor)}` : ''}`;
        const response = await request(endpoint, { headers });
        if (!response.ok) throw new Error(`read failed (${response.status})`);
        const data = await response.json();
        found ||= data.results.some((block) => block.type === 'embed' && block.embed.url === post.postUrl);
        cursor = data.has_more ? data.next_cursor : null;
        if (data.has_more && !cursor) throw new Error('incomplete block list');
      } while (cursor && !found);
      if (found) continue;
      const response = await request(`https://api.notion.com/v1/blocks/${id}/children`, { method: 'PATCH', headers,
        body: JSON.stringify({ children: [{ object: 'block', type: 'embed', embed: { url: post.postUrl } }] }) });
      if (!response.ok) throw new Error(`write failed (${response.status})`);
      added++;
    } catch (error) {
      errors.push(`${post.postId || post.url}: ${error.message}`);
    }
  }
  return { added, errors };
}
