# OCTY71-102 neuroscience exam practice

A minimal static site for practising the OCTY71-102 (Neuroscience) end-of-semester exam.

**Contents:**
- Mocks 1 and 2, each a full paper: 30 MCQs (5 options) + 9 short answers (70 marks), 135 minutes
- Mock 3: 9 integrative short answers (70 marks)
- A topic bank for each examinable week

**Features:**
- **Exam mode.** A timed paper that you submit at the end. You then get:
  - your score for each week
  - feedback on every option
  - the mark points for each short answer, which you self-mark part by part
- **Practice mode.** You check each MCQ as you go, and reveal each short answer's mark points when you're ready.
- **One answer box per short answer**, as in Respondus. It is pre-labelled a), b), c)…, and its meter counts your points in each part against its marks. Spellcheck is off, as in the real exam.
- **Timer.**
  - Settings: full exam (135 min, no perusal), short answers only (95 min), MCQs only (30 min), a suggested time for each topic bank, a custom time, or a stopwatch.
  - You can pause it, and it survives a page reload. Overtime is recorded.
- **Export.** Download as Markdown either the questions, the questions + answers, or your attempt with its feedback. You can also print or save as PDF.
- **Saved locally.** Everything is saved only in your browser's `localStorage`, under the `nx102:` prefix (separate from the OCTY71-101 site).

Every question and answer is built only from the course files, and cites its slide or page, e.g. `[M04 p203]` or `[W04 S5]`.

This is an unofficial study aid.

## Updating the questions
The questions come from the revision kit (`exam-prep/10-question-bank/items/*.json`). After editing them, rebuild and push:

```
python -I -X utf8 exam-prep/tools/assemble.py
python -I -X utf8 exam-prep/tools/build_site.py
cd exam-site
git add -A
git commit -m "Update questions"
git push
```

**Live site:** <https://heysx8-jpg.github.io/neuro-exam-practice/> (GitHub Pages, `main` branch, root). It updates about a minute after each push.

The site has no build step or dependencies: `index.html`, `style.css`, `app.js` and `data.js`.
