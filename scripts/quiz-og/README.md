# /quiz share images

`public/quiz/og.png` (intro) and `public/quiz/og-{night,slow,cash,craft,scale}.png` are the share images for `/quiz` and `/quiz?r=<type>`. They are static 1200×630 PNGs, captured from the dev-only page `app/(new)/quiz/og-preview/page.tsx`. That page uses the quiz's own illustration, copy and fonts, and returns 404 in production.

Re-render them after changing a result's name, tagline, sign or palette in `constant/quiz.ts`, or the preview page's layout:

```bash
npm run dev    # http://localhost:3000
```

```bash
S=quizog
agent-browser --session $S set viewport 1200 630 1
for r in "" night slow cash craft scale; do
  agent-browser --session $S open "http://localhost:3000/quiz/og-preview${r:+?r=$r}"
  agent-browser --session $S eval "document.fonts.ready.then(() => 1)"
  sleep 1
  agent-browser --session $S screenshot "public/quiz/og${r:+-$r}.png"
done
agent-browser --session $S close
```

Check each file is 1200×630 and under 300 KB (LINE and WhatsApp skip larger previews):

```bash
sips -g pixelWidth -g pixelHeight public/quiz/*.png && ls -l public/quiz
```

Social apps cache previews. After a re-render ships, refresh a link's cached preview with the Facebook Sharing Debugger (also used by Threads); LINE refreshes its cache on its own.
