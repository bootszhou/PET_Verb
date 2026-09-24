# 趣味测验增加中英配对模式 — 设计文档

日期：2026-09-24
状态：已批准（方案 A，用户确认「可以」）

## 背景与目标

趣味测验（`src/pages/Quiz.tsx`）现有三模式：看英文选中文 / 看中文选英文 / 听发音选单词，均为单题 4 选 1。新增第四模式「中英配对」：左列 10 个英文单词，右列 10 个打乱的中文词义，用户逐对点选配对。练习导向：可重试直到全部配对成功。

## 方案

Quiz 页模式菜单加第四项；答题阶段按模式分流——现有三模式渲染题干 + 4 选项，配对模式渲染新组件 `MatchingBoard`；结算复用现有 result 阶段与每日任务体系。不新建页面，不改动 `QuizQuestion` 单题模型（组件内用 `type Mode = QuizMode | 'match'` 判别，`buildQuiz` 不接收 'match'）。

## 出题逻辑

`src/services/quizEngine.ts` 新增：

```ts
buildMatchRound(words: Word[], count = 10): Word[]
```

- 洗牌后选取至多 count 个目标词，**双重去重**（词库有 293 组重复词义、75 个同词不同义词形）：
  - 同一词形（不区分大小写）只保留词表顺序的第一个词条——否则板上出现两个 "watch"（手表/观看），既困扰孩子，也让「英文→词义」映射无法消歧
  - 入选词之间词义互不相同——否则两个相同中文都"正确"，判定歧义
- 词源沿用现有逻辑：已学词 ≥10 个用已学词，否则用全词库（Quiz 页选择词池后传入）
- 返回值即本局目标词；左右两列顺序由组件各自洗牌，保证错位

## 配对交互（`src/components/MatchingBoard.tsx`）

props：`{ words: Word[]; onPair: () => void; onDone: () => void }`，组件内部状态机：

- 左列英文按钮（`data-testid="match-en"`）、右列中文按钮（`data-testid="match-zh"`），两列独立 `shuffle`
- 三态：默认 → 选中高亮（左词可重选切换）→ 已配对变绿锁定（disabled）
- 点英文同时播放发音（复用 `speak()`，帮助联想）
- 判分：选中左词后点右义——配对成功两项变绿锁定，`onPair()`；失败两项红闪抖动约 0.5s 后**均回到默认态（左词需重新点选），可无限重试，不记错误数**
- 已配对的按钮 disabled，点击无响应
- 顶部进度 `已配对 x/10`；全部配对完成调用 `onDone()`

## Quiz.tsx 集成

- `MODES` 增加：`{ id: 'match', emoji: '🔗', label: '中英配对', desc: '10 个单词找到它的意思' }`
- 开始配对：`matchWords = buildMatchRound(pool, 10)`；答题阶段 `mode === 'match'` 时渲染 `<MatchingBoard words={matchWords} onPair={...} onDone={...} />`
- 每配对成功一对：金币 +5（`addCoins(5)`，不发 CoinBurst，避免 10 连发）
- `onDone`：CoinBurst 一次 + `setQuizDone()` 计入今日测验任务 → 进入 result 阶段
- **不调用 `setQuizScore`**：配对模式必然 10/10 满分，写入会稀释 bestQuizScore（`Math.max` 语义，见 userStore.ts:147-151）的含金量
- result 阶段对配对模式的展示：「10/10 全部配对成功 🎉」+ 本轮金币 + 「今日测验任务完成 ✓」，不显示得分行；其余三模式结果页不变

## 结算语义小结

| 项 | 配对模式 | 现有三模式 |
|---|---|---|
| 金币 | 5 × 对数（满 50） | 5/题 + 连击加成 |
| setQuizDone | 完成即达成 | 得分 ≥60 |
| setQuizScore | 不写 | 写（Math.max） |
| 结果页 | 配对成功 + 金币 | 得分/答对/连对/金币 |

## 测试

`scripts/e2e-learn.mjs` 新增第 8 步（现有 7 步不受影响，模式菜单第一项仍是「看英文选中文」）：

1. 进入测验页点击「中英配对」菜单卡片
2. 断言出现 10 个 `match-en` 与 10 个 `match-zh` 按钮
3. 第 1 对故意先点错误中文，断言两项未被锁定（仍 enabled，验证可重试），再点正确中文
4. 剩余 9 对通过 `vocab.json` 英文→词义映射精确匹配依次点完
5. 断言出现「全部配对成功」结果文案与「今日测验任务完成」

运行：`npm test`（先 `npm run build && npm run preview`，测试浏览器由 `scripts/browser.mjs` 解析）。

## 影响面

| 文件 | 变更 |
|---|---|
| `src/services/quizEngine.ts` | 新增 `buildMatchRound` |
| `src/components/MatchingBoard.tsx` | 新建配对组件 |
| `src/pages/Quiz.tsx` | 第四模式菜单项、配对渲染、金币/任务结算分支 |
| `scripts/e2e-learn.mjs` | 新增配对模式 E2E 步骤 |
