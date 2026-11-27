/* 구글 지도 공유 목록 읽기 함수 (Vercel)
 * 앱이 보낸 목록 링크(maps.app.goo.gl 등) → 장소 이름·좌표·메모.
 * 예전에는 구글 시트 스크립트가 대신 읽었는데, 구글 서버 안에서 부르면 구글 지도가 막는 일이 있어 앱 서버로 옮겼다.
 * 구글 주소만 따라간다(아무 주소나 대신 열어 주지 않도록). 구글 공식 방법이 아니라 화면이 바뀌면 안 될 수 있다. */
// 짧은 링크는 브라우저인 척하면 바로 넘겨주지 않고 화면(200)을 준다 → 일부러 브라우저 이름표를 붙이지 않는다.

function okHost(u) {
  const m = /^https:\/\/([^\/?#]+)/i.exec(u || '');
  if (!m) return false;
  const h = m[1].toLowerCase();
  return h === 'maps.app.goo.gl' || h === 'goo.gl' || h === 'g.co' || h === 'maps.google.com' || h === 'google.com' ||
    h === 'www.google.com' || /^(www\.)?google\.(co\.jp|co\.kr)$/.test(h);
}
const listId = u => {
  const m = /!2s([A-Za-z0-9_-]{20,})/.exec(u) || /(?:placelists|userlists)\/list\/([A-Za-z0-9_-]{20,})/.exec(u);
  return m ? m[1] : '';
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: 0, error: 'method' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  let u = String((b && b.url) || '').trim().slice(0, 600), id = '';
  if (!okHost(u)) return res.status(200).json({ ok: 0, error: 'host' });
  try {
    for (let i = 0; i < 6 && !(id = listId(u)); i++) {
      const r = await fetch(u, { redirect: 'manual' });
      const loc = r.headers.get('location');
      if (!loc) { if (r.status === 200) id = listId(await r.text()); break; }
      u = new URL(loc, u).href;
      if (!okHost(u)) return res.status(200).json({ ok: 0, error: 'host' });
    }
    if (!id) return res.status(200).json({ ok: 0, error: 'nolist' });
    const api = 'https://www.google.com/maps/preview/entitylist/getlist?authuser=0&hl=ko&gl=kr&pb=' +
      '!1m4!1s' + id + '!2e2!3m1!1e1!2e2!3e2!4i500';
    const r = await fetch(api);
    if (!r.ok) return res.status(200).json({ ok: 0, error: 'google' + r.status });
    let d;
    try { d = JSON.parse((await r.text()).replace(/^\)\]\}'\s*/, '')); } catch (e) { return res.status(200).json({ ok: 0, error: 'parse' }); }
    const m0 = (d && d[0]) || [], items = m0[8] || [], places = [];
    items.forEach(it => {
      try {
        const n = String(it[2] || '').trim(), co = ((it[1] || [])[5]) || [];
        if (!n) return;
        places.push({ n, lat: typeof co[2] === 'number' ? co[2] : null, lng: typeof co[3] === 'number' ? co[3] : null, memo: String(it[3] || '').trim().slice(0, 80) });
      } catch (e) {}
    });
    if (!places.length) return res.status(200).json({ ok: 0, error: 'empty' });
    return res.status(200).json({ ok: 1, name: String(m0[4] || ''), places: places.slice(0, 200) });
  } catch (e) {
    return res.status(200).json({ ok: 0, error: 'net' });
  }
};
