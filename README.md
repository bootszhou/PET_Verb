# PET 背单词（Web / PWA）

面向 10–15 岁 PET 备考学生的主题词汇学习应用。糖果色卡通风格，支持 iPad / Android 平板 / PC / 手机浏览器，可安装到主屏幕（PWA），完全离线可用。

## 功能

| 模块 | 说明 |
|------|------|
| 🏠 首页 | 今日任务（新学/复习/测验）、连续天数、金币、每日宝箱、总进度 |
| 📚 主题学习 | 23 个 PET 主题 4 选 1 学习，单词+音标+发音（Web Speech），收藏 |
| 🎯 趣味测验 | 看英文选中文 / 看中文选英文 / 听发音选单词 / 中英配对，连对奖励 |
| ✏️ 拼写挑战 | 听发音拼单词，提示首字母 |
| ⌨️ 听写模式 | 听发音整词听写，逐字母反馈 |
| 🔄 复习中心 | 今日复习（简化艾宾浩斯间隔重复）、错题本、收藏夹 |
| 🏅 奖励 | 徽章墙、头像装扮、主题皮肤、金币 |
| 👤 个人中心 | 账号管理（新建/切换/删除）、昵称/头像、学习统计、每日目标、数据导出/导入/清除 |

> 学习/测验/拼写/听写的答题结果都会写入间隔重复进度，影响后续「今日复习」的到期词。

## 多用户（同一台设备多人共用）

开头「谁在学单词？」选人页，每个账号的学习进度、金币、徽章、每日任务完全独立。

- **首次使用**自动创建「小学霸」账号，打开即学，不用注册。
- **加人**：个人中心 → 账号管理 → ＋ 新建账号（最多 8 个），选头像起名字即可。
- **切换**：个人中心点账号卡片直接切；重新打开 App 时会先停在选人页。
- **删除**：个人中心 → 删除当前，该账号的进度和金币一起清掉，其他人不受影响。
- 升级前的老数据会自动迁移成第一个账号，昵称/金币/连读/进度/徽章都保留。
- 数据结构已按「将来能云同步」设计（账户用稳定 UUID 做主键、带 updatedAt 与墓碑标记），目前只存本地 IndexedDB。


## 开发

```bash
npm install        # 安装依赖
npm run dev        # 开发服务器 http://localhost:5173
npm run build      # 生产构建 → dist/
npm run preview    # 预览构建产物 http://localhost:4173
npm test           # 冒烟 + 学习流程 + 多账户 + 老数据迁移（需本机装有 Edge）
npm run icons      # 重新生成 PWA 图标
```

## 部署（阿里云轻量服务器，10 人以内）

1. 本地 `npm run build` 生成 `dist/`
2. 上传 `dist/` 到服务器 `/var/www/pet-vocab`
3. Nginx 配置（已按相对路径打包，任意子路径/IP 均可）：

```nginx
server {
    listen 80;
    server_name 你的服务器IP;
    root /var/www/pet-vocab;
    index index.html;
    location / { try_files $uri $uri/ /index.html; }
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml;
}
```

4. 浏览器访问 `http://你的服务器IP` 即可；更新时重新构建并覆盖 `dist/`

> 说明：本应用使用 HashRouter + 相对资源路径，无需服务器 rewrite 规则也能运行；
> 若需 PWA「添加到主屏幕」，请使用域名 + HTTPS（国内服务器需 ICP 备案）。

## 技术栈

React 19 + TypeScript + Vite 8 + Tailwind CSS 4 + Dexie.js(IndexedDB) + Zustand + Framer Motion + vite-plugin-pwa

## 数据说明

- 词表：`public/vocab.json`（1836 词 / 23 主题，源自《新版 PET 备考主题词汇表》）
- 学习记录存于浏览器 IndexedDB（`pet-vocab-db`），不上传任何服务器
- 换设备/清缓存前可在「个人中心 → 导出学习数据」备份 JSON
