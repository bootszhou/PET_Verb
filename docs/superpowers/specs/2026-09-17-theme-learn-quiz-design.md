# 主题学习改为 4 选 1 词义选择 — 设计文档

日期：2026-09-17
状态：已批准（用户确认「可以」）

## 背景与目标

主题学习页（`src/pages/Learn.tsx`）原流程：闪卡正面英文、可翻转看释义，然后用户自评「😎 认识 / 🤔 不认识」。自评容易被孩子敷衍点「认识」。

新流程：**给出 4 个中文词义选项，点选判断**。选对 → 视为已认识；选错 → 视为不认识（进入复习队列）。不再使用自评按钮，不再翻卡。

## 方案

测验式布局，与 Quiz 页（`src/pages/Quiz.tsx`）交互保持一致：

- 上方题干卡：英文 + 音标 + 🔊 发音按钮（切词自动发音一次，沿用现有 `AutoSpeak`）
- 下方 2×2 选项网格：4 个中文词义
- 点选后立即判分并锁定选项：
  - 选对：正确项绿框 ✓
  - 选错：所选项红框 ✗，同时高亮正确项绿框 ✓
  - 下方浮现对照行 `english = 中文词义` 与「下一词」按钮

## 出题逻辑

在 `src/services/quizEngine.ts` 新增：

```ts
buildLearnQuestions(deck: Word[], allWords: Word[]): QuizQuestion[]
```

- 对 `deck` 中每个词生成一题（`mode: 'en2zh'`）
- 干扰项：从同主题（同一 `deck`，即当前主题）其余单词中随机抽 3 个，沿用 `sameMeaning` 去重（词库有 293 组重复词义，必须过滤，否则出现两个同义选项）
- 兜底：若主题内可用干扰项不足 3 个，从全词库补足，保证永远是 4 选 1（当前数据最小主题 14 词，兜底仅防御未来数据变动）
- 4 个选项洗牌后排列，`correctIndex` 记录正确项下标

## 判定与奖励（`Learn.tsx`）

- 选对：`mark(word.id, true)`、`+2 🪙`（含 `CoinBurst`）、答对数 +1
- 选错：`mark(word.id, false)` —— 由 `spacedRepetition.scheduleNext` 安排 10 分钟后复习，行为与现状「不认识」完全一致
- 每张词（无论对错）都 `addLearn(1)`
- 排序逻辑不变：没学过优先 → 待复习 → 学习中 → 已掌握

## 完成页

- 统计文案由「😎 认识 / 🤔 不认识」改为「✅ 答对 / ❌ 答错（已加入复习）」
- 卡片数、金币统计、「再学一遍」逻辑不变

## 清理

`src/components/FlashCard.tsx` 仅被 Learn 页引用，改版后无引用，**删除该文件**。

## 文案

- 底部提示由「点 🔊 听发音 · 点卡片看释义」改为「选出正确的词义 · 点 🔊 听发音」

## 测试

更新 `scripts/e2e-learn.mjs`（测试依赖本机 Edge + puppeteer-core，先 `npm run build && npm run preview`）：

1. **答对路径**：脚本直接读 `public/vocab.json` 建立 英文→词义 映射（puppeteer 每次全新 profile，IndexedDB 为空，首次必从该文件导入，数据一致）；进入主题学习后读取题干单词，**精确匹配**（`trim` 后全等，避免"包"误配"书包"）点击对应选项；连续 3 词后回首页验证「新学 3/10」、金币 ≥ +6
2. **答错路径**：再次进入该主题，对 3 个词故意点击词义不匹配的选项；到复习页验证答错词进入「今日复习」（数量 ≥ 3）、复习弹层可打开
3. 原有断言保留：主题列表 23 个、测验页出题、页面无 JS 报错

运行：`npm test`（smoke + e2e）。

## 影响面

| 文件 | 变更 |
|---|---|
| `src/services/quizEngine.ts` | 新增 `buildLearnQuestions` |
| `src/pages/Learn.tsx` | 改为出题-选择-判分流程，移除翻卡与自评按钮 |
| `src/components/FlashCard.tsx` | 删除 |
| `scripts/e2e-learn.mjs` | 改写学习流程步骤 |
