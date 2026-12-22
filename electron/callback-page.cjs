// The page the browser shows after Google sent it back to the app.
const escapeHtml = (text) => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function content(status) {
  if (status.phase === 'done') {
    const { title, thumbnail } = status.channel;
    const picture = /^https:\/\/[\w.-]+\//.test(thumbnail || '')
      ? `<img src="${escapeHtml(thumbnail)}" alt="" referrerpolicy="no-referrer">`
      : '<span class="mark">&#10003;</span>';
    return { picture, title: `${title} is connected`, text: 'You can close this tab and go back to Youpload.' };
  }
  if (status.phase === 'api-disabled') {
    return { picture: '<span class="mark">1</span>', title: 'One switch left', text: 'Go back to Youpload. It shows how to turn on YouTube Data API.' };
  }
  return { picture: '<span class="mark bad">!</span>', title: 'The channel is not connected', text: status.message || 'Go back to Youpload and try again.' };
}

function callbackPage(status) {
  const { picture, title, text } = content(status);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Youpload</title>
<style>
  * { box-sizing: border-box; margin: 0 }
  body { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #000; color: #fff;
    font: 400 16px/1.5 "DM Sans", -apple-system, "Segoe UI", sans-serif }
  main { width: 100%; max-width: 400px; padding: 40px 32px; border-radius: 20px; background: #242423; text-align: center }
  img, .mark { width: 72px; height: 72px; border-radius: 50%; margin-bottom: 20px }
  .mark { display: inline-grid; place-items: center; background: #7FE0C4; color: #000; font-size: 32px; font-weight: 500 }
  .bad { background: #F0736A }
  h1 { font-size: 24px; font-weight: 500; line-height: 1.2; letter-spacing: -.02em; overflow-wrap: anywhere }
  p { margin-top: 10px; color: #BDBDB8 }
</style>
</head>
<body><main>${picture}<h1>${escapeHtml(title)}</h1><p>${escapeHtml(text)}</p></main></body>
</html>`;
}

module.exports = { callbackPage, escapeHtml };
