# Gomoku Online · 五子棋

一个完全在浏览器本地运行的五子棋（连珠）游戏。首页完成语言、模式、难度与执子设置；对局页是一张可缩放平移的棋盘，操作以少量悬浮岛浮在棋盘之上。构建产物为纯静态文件，支持安装为 PWA 并离线对弈，可直接部署到 GitHub Pages。

## 特性

- **十五路棋盘，有禁手规则**。黑先白后，横、竖、斜先连成五子者胜；黑棋的长连、四四、三三会被直接拦下，成五优先于禁手。
- **人机 / 双人**。人机模式提供「初识 / 从容 / 深思」三档棋力，可选执黑、执白或随机。
- **二次点击确认落子**。小格棋盘上第一次点击预选（幽灵子 + 呼吸圆环），再次点击同一交叉点才落子，避免误触。
- **缩放与平移**。桌面端滚轮缩放、拖拽平移；移动端双指缩放、单指拖拽，另有复位按钮。
- **无限悔棋**。人机模式下自动回退到轮到你落子的位置。
- **首页与对局分离**。语言、模式、棋力、执子都在首页，一屏放下、不需要滚动；对局页只留三块悬浮岛：左上角是品牌 + 回到开始 + 棋谱，左下角显示该谁落子，右下角是悔棋/重开/帮助/缩放。
- **战绩与结算**。首页在棋力下方同时列出初识 / 从容 / 深思三档的胜 / 负 / 和，并高亮当前难度；只统计人机对战。一旦分出胜负即视为结算，不再出现「继续对局」。
- **本局棋谱与回放**。棋谱以「手数 + 黑/白坐标」的竖排表格展示，自动滚动到当前手；桌面端是右侧栏（棋盘自动让位），手机端是底部弹层，可前进、后退或自动播放，只保留当前一局。
- **中英双语**。首页切换语言，界面文案与规则说明同步更新，偏好记录在本地。
- **自动存档与续局**。每手落子后写入本地快照；刷新页面会直接回到棋局，换一个会话进入则可在首页点「继续对局」。
- **可安装、可离线**。带 Web App Manifest 与 Service Worker，装到桌面后断网也能开局，且能继续已保存的棋局。
- **零后端、零外部资源**。不加载字体、图片或 CDN；机器人跑在 Web Worker 里，主线程始终保持流畅，主包约 43 KB gzip。

## 技术栈

| 层次 | 选择 |
| --- | --- |
| 构建 | Vite 8 |
| 框架 | Vue 3.5 + TypeScript 6 |
| 样式 | Tailwind CSS 4（CSS-first `@theme` 设计令牌） |
| 棋盘 | Canvas 2D（按 DPR 渲染，自适应缩放） |
| 机器人 | 自研 TypeScript 引擎，Web Worker 中运行 |

## 本地运行

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # 产物输出到 dist/
npm run preview   # 预览生产构建
npm run typecheck # vue-tsc 类型检查
npm test              # Vitest：规则 / AI / 存档 / 战绩 / 结算
npm run typecheck:tests # tsc：测试与核心模块的类型检查
```

## 部署到 GitHub Pages

1. 将仓库推送到 GitHub，默认分支为 `main`。
2. 进入仓库 **Settings → Pages → Build and deployment**，把 **Source** 设为 **GitHub Actions**。
3. 推送后 `.github/workflows/deploy.yml` 会自动执行 `npm ci`、`npm run build` 并发布 `dist/`。

`vite.config.ts` 使用 `base: './'`，资源全部为相对路径，因此项目页（`https://<user>.github.io/<repo>/`）和自定义域名都能直接工作；`public/.nojekyll` 用于关闭 Jekyll 处理。

### PWA 与离线

- `public/manifest.json` 声明名称、主题色与 192/512/maskable 图标；`public/sw.js` 在安装时预缓存应用外壳，并读取构建产出的 `precache-manifest.json`，把带哈希的 JS/CSS 与 AI worker 一并缓存，首次安装后即可完全离线。缓存名由构建内容哈希生成（`gomoku-<hash>`），新版本激活时只清理旧的 `gomoku-*` 缓存，因此每次部署都会换掉上一版的哈希资源，不会越积越多。导航请求走「网络优先、缓存兜底」，静态资源走「缓存优先、后台更新」。
- Service Worker 只在生产构建中注册（见 `src/main.ts`），开发服务器不会被缓存。
- 想本地验证安装与离线：`npm run build && npm run preview`，用 Chrome 打开后可从地址栏安装，DevTools → Application → Service Workers 可勾选 Offline 测试。iOS Safari 通过「分享 → 添加到主屏幕」安装。

## 规则实现说明

- 黑棋必须恰好连成五子才算胜；白棋五子及以上均算胜（连珠规则）。
- 禁手判定：对黑棋的落点逐方向检查长连、四四、三三。四 = 再落一子即可成五；活三 = 再落一子即可成活四。成五的着法先于禁手判定，因此不会被误判为长连。
- 落在禁手点时界面不落子并给出提示；机器人执黑时会在根节点过滤所有禁手点。
- 判定基于「一着成五 / 一着成活四」的正向推导，覆盖常规三三、四四、长连。极少数需要递归反推「该点本身是否为禁手」的边界局面，可能与 RIF 裁判细则存在差异。

## 机器人引擎

引擎位于 `src/game/ai.ts`，编译后 worker 约 15 KB，不依赖任何第三方棋力库：

- **增量棋型评估**：棋盘被拆成行、列、两组斜线共 88 条线；落子只重算经过该点的 4 条线，用五格滑窗维护黑白双方总分，兼顾活四、冲四、眠三、活三与断点。
- **候选点生成**：只搜索已有棋子两格内的空点，按「进攻分 + 防守分」排序并截断。
- **开局**：极小的开局库处理开局前几手——黑棋占中心、白棋走对角、黑棋完成对角交换，避免在空盘上耗时搜索。
- **搜索**：Negamax + Alpha-Beta、PVS（主变例搜索）、Zobrist 置换表、杀手着法、偶数层迭代加深，带硬性时间预算（初识 0.3s / 从容 0.9s / 深思 2.0s）与最少思考停顿。
- **战术保障**：先检查自己的成五点；若对手下一手可成五，则只搜索封堵点（强制应手剪枝，直接砍掉整层分支）。
- **算杀（VCT）**：「深思」在常规搜索前先跑威胁空间搜索：可以做四，也可以做活三逼对手封堵；只有对手的每一种封堵都仍然输，才判定为杀。若对手存在反四着法，则保守地放弃该线路，避免算出一条假杀。VCT 在 2.0s 预算内占用约 0.45s，能找到远超名义深度的长杀；对黑棋逐层过滤禁手。
- **防守预判**：定招前用 VCT 反查评分最高的几个点（最多 4 个），如果对方存在四连或双三杀，就换一个不中招的着法（最多 240ms）。
- **难度曲线**：三档由搜索深度（2 / 8 / 14）、宽度（10 / 14 / 14）、时间与随机扰动共同决定（初识 0.3s / 从容 0.9s / 深思 2.0s），「初识」会在不致命的候选里模拟人类失误，「深思」不做随机化。
- **当前局限**：VCT 已支持连续与跳三，但对手反三的反击是通过「存在反四则放弃」的保守规则处理的；没有完整的开局库、通用的静态搜索与 NNUE。棋力是休闲到中等偏上，不是 Gomocup 级别。

### 现成算法库评估

在动手写引擎之前，评估了社区里常见的 gomoku / renju / gomoku-ai / wuziqi 方案：

| 方案 | 形态 | 算法 / 规则 | 许可证 | 结论 |
| --- | --- | --- | --- | --- |
| [lihongxun945/gobang](https://github.com/lihongxun945/gobang)（含多个 fork） | 完整 Vue 网页应用 | JS：Alpha-Beta、Zobrist、迭代加深、算杀 | 未标注 | 知名度高、教程完整，但算法与应用耦合、多年未维护，只能拆出来重写 |
| [danielmartinezvigo/renju](https://github.com/danielmartinezvigo/renju)（npm `renju`） | 纯规则引擎 | 禁手判定，无 AI | MIT | 体积小、接口干净，适合做禁手规则参照；2020 年后未更新 |
| [kevin2014123/gomoku-ai](https://github.com/kevin2014123/gomoku-ai) | 网页应用 | Minimax + Alpha-Beta，深度最高 14，含段位系统 | 未核实 | 有参考价值，但不是可复用库 |
| [npm `gomokuai`](https://www.npmjs.com/package/gomokuai) | 极小工具库 | 启发式 + 随机落子 | LGPL-3.0 | 棋力弱、接口简陋，LGPL 还要求动态链接合规 |
| [@mypridelife/gomoku](https://www.npmjs.com/package/@mypridelife/gomoku) | Vue 3 组件 | Minimax + Alpha-Beta | MIT | 是「整套组件」而非引擎，v1.0.0、周下载量约 1，不适合作为长期依赖 |
| [Narabe](https://johnmorrisdotca.github.io/narabe/) | 规则引擎 | 52 种变体，含 renju / omok | 未核实 | 规则覆盖广，但没有算力，且要求 Node 22+ |
| [Rapfi](https://github.com/dhbloo/rapfi) | C++ NNUE 引擎 | Gomocup 冠军级，已有 WebAssembly 构建 | GPL-3.0 | 棋力最强，但 GPL 传染、1.3 MB 起（NNUE 权重约 10 MB）、难度曲线不可控，本项目未内置 |

**结论**：现成方案要么是「应用而非库」，要么缺少完整禁手规则，要么受许可证或资源体积限制。因此本项目自研了一个与规则层深度集成的 TypeScript 引擎：体积小、难度可控、无第三方许可负担，并能在前端直接过滤禁手点。

**升级路径**：若要追求职业级棋力，可按 Rapfi 的 Piskvork 文本协议接入其 WebAssembly 构建（社区已有 `rapfi-wasm` 与同类实现），把 worker 内部实现替换掉即可，界面与对局流程无需改动；代价是接受 GPL-3.0 与 1–10 MB 的引擎资源。

## 目录结构

```
src/
├─ App.vue                  # 孤岛式布局、状态岛、结算与浮层
├─ main.ts
├─ i18n.ts                  # 中英双语词典与切换
├─ style.css                # Tailwind 4 主题、莫奈配色、岛屿样式
├─ components/
│  ├─ BoardStage.vue        # Canvas 棋盘、棋子、缩放/平移/点击手势
│  ├─ HomeScreen.vue        # 首页：语言、模式、难度、执子、继续对局
│  ├─ LogoMark.vue          # 四子品牌标记
│  ├─ ReplayPanel.vue       # 本局棋谱与回放
│  ├─ RulesPanel.vue        # 规则说明
│  └─ StoneDot.vue          # 棋子色点
├─ composables/
│  └─ useMatch.ts           # 对局状态机、AI 调度、悔棋、回放、持久化
└─ game/
   ├─ types.ts
   ├─ rules.ts              # 连五、长连、三三/四四禁手
   ├─ difficulty.ts         # 三档难度的搜索参数
   ├─ opening.ts            # 极小的开局库
   ├─ snapshot.ts           # 对局快照的序列化与校验
   ├─ stats.ts              # 各难度的胜/负/和战绩
   ├─ ai.ts                 # Negamax + VCF/VCT 引擎
   └─ ai.worker.ts          # Worker 入口

public/
├─ manifest.json            # PWA 清单
├─ sw.js                    # 离线缓存
└─ icons/                   # 192 / 512 / maskable / apple-touch

tests/
├─ rules.test.ts            # 连五、长连、三三/四四禁手
├─ ai.test.ts               # 挡五、收杀、VCF、VCT、断三
├─ snapshot.test.ts         # 存档校验
├─ stats.test.ts            # 战绩统计
└─ settle.test.ts           # 结算与续局
```

## 浏览器要求

现代常青浏览器（Chrome / Edge / Safari 16+ / Firefox 最近版本）。依赖 ES Module Worker、Canvas 2D、CSS `color-mix()` 与 Service Worker（离线能力）；不支持 IE。

## 许可证

本项目以 **GNU General Public License v3.0 or later** 发布，完整文本见 [LICENSE](./LICENSE)。

```
Copyright (C) 2026 Gomoku Online contributors

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later version.
```
