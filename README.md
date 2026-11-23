# Get Lyrics

上传音乐文件（或手动填写信息），搜索歌词并下载 LRC 等歌词文件的网页。可以纯静态部署，也可以配合自带的零依赖 Node 服务获得网易云的人工翻译与罗马音。

- **本地解析元数据**：使用 [music-metadata](https://github.com/Borewit/music-metadata) 在浏览器内读取 MP3 / FLAC / M4A / OGG / OPUS / WAV / APE 等格式的标签、时长、封面，文件不会上传；无标签时根据文件名（`歌手 - 歌名`）推测，并会修复 CJK 软件常见的乱码标签。
- **歌词数据源**：[LRCLIB](https://lrclib.net)（lrcget 使用的同一数据库），结构化搜索与关键词搜索并行，再按歌名 / 歌手 / 专辑相似度与时长差综合排序，标出最佳匹配。
- **导出格式**：LRC（逐行）、增强 LRC（逐字卡拉 OK，来自 LRCLIB 的 word-sync 数据）、SRT 字幕、纯文本；可写入 `[ti][ar][al][length]` 标签，可整体调整时间偏移；文件名默认与音频文件同名，放在同一目录即可被播放器自动加载。
- **预览**：加载了音频时直接播放本地文件并同步高亮（逐字填充），未加载音频时用静音计时器预览时间轴；点击任意行跳转。
- **缓存**：搜索结果缓存在浏览器 IndexedDB（7 天），重复搜索即时返回；页脚可一键清除。
- **人工翻译与罗马音（可选）**：通过自带的 Node 服务读取网易云音乐的人工中文翻译与罗马音，不做任何机器翻译。即使选中的是 LRCLIB 的逐字歌词，也会自动找到网易云的同一首歌并逐行对齐；可切换网易云版本、分别开关翻译 / 罗马音，导出时可选「分行」或「同一行」排版，并署名翻译贡献者。
- **体验**：亮 / 暗主题（跟随系统，切换时有圆形扩散动画）、中 / 英 / 日三语、全局拖放、键盘快捷键（`/` 聚焦歌名、`Enter` 搜索、`Space` 播放）、移动端底部抽屉。所有弹窗 / 下拉 / 提示 / 开关均为自定义组件，不使用 `alert`、原生 `<select>` 或 `title` 提示。

## 两种部署方式

| | 纯静态 | Node 服务 |
| --- | --- | --- |
| 部署 | `dist/` 放到任意静态托管 | `npm start`（同时提供网页和 API） |
| 歌词来源 | LRCLIB | LRCLIB + 网易云 |
| 翻译 / 罗马音 | 不可用（入口自动隐藏） | 填写访问令牌后可用 |

LRCLIB 的 API 支持 CORS，浏览器可以直接请求；元数据解析也在本地完成，所以核心功能不需要后端。网易云不允许跨域请求（也不支持 JSONP），因此由 `server/index.mjs` 代理。

### Node 服务

零依赖，需要 Node ≥ 22.9。

```bash
cp .env.example .env
# 生成一个随机令牌写入 GL_API_TOKEN
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"

npm install
npm run build
npm start            # 默认 http://0.0.0.0:8787
```

- **鉴权**：服务器 `.env` 中的 `GL_API_TOKEN` 与用户在网页右上角钥匙按钮中填写的令牌一致才能使用网易云接口（请求头 `Authorization: Bearer <token>`，常量时间比较）。令牌只保存在用户浏览器里，不会打包进前端代码。
- **防滥用**：每个 IP 每分钟最多 60 次 API 请求；15 分钟内输错 10 次令牌会被暂时锁定。只代理搜索与歌词两个固定接口，不是开放代理。
- **缓存**：内存 LRU + 磁盘（`.cache/`），歌词 7 天、搜索 1 天，并合并并发的相同请求。
- **反向代理**：放在 nginx / caddy 后面时设置 `GL_TRUST_PROXY=1`，限流才会使用真实客户端 IP。建议通过 HTTPS 访问，避免令牌明文传输。
- **开发**：一个终端运行 `npm run dev:api`，另一个运行 `npm run dev`，Vite 会把 `/api` 转发到 8787 端口。

systemd 示例：

```ini
[Service]
WorkingDirectory=/path/to/get-lyrics-website
ExecStart=/usr/bin/node --env-file=.env server/index.mjs
Restart=on-failure
```

如果以后想接入 QQ 音乐 / Musixmatch 等其他数据源（参考 sunamu 的封装），实现 `src/lib/providers/types.ts` 中的 `LyricsProvider` 接口并在 `src/lib/providers/index.ts` 中注册即可。

## 开发与构建

```bash
npm install
npm run dev       # 本地开发
npm run build     # 类型检查 + 输出静态网页到 dist/
npm run preview   # 预览构建结果（纯静态）
npm start         # 用 Node 服务运行（含网易云翻译 / 罗马音）
```

构建使用相对路径（`base: './'`），`dist/` 可以直接放到 GitHub Pages 子路径、对象存储或任意目录下。

## 添加新语言

在 `src/i18n/locales/` 新建一个文件（例如 `ko.ts`），参照 `ja.ts`：

```ts
import type { LocaleModule } from '../types'
import type { MessageSchema } from './en'

const messages: MessageSchema = { /* 翻译，缺少键会报类型错误 */ }

export default {
  meta: { code: 'ko', name: 'Korean', nativeName: '한국어', htmlLang: 'ko', match: ['ko'] },
  messages,
} satisfies LocaleModule
```

语言文件会被自动发现：语言菜单、浏览器语言检测、`<html lang>` 都无需改动。

## 目录结构

```
server/index.mjs        零依赖 Node 服务：静态文件 + 网易云代理 + 鉴权 + 缓存
src/
  App.vue                 布局（≥1200px 三栏；更窄时预览为侧边 / 底部抽屉）
  store.ts                全局状态与搜索流程
  config.ts               仓库地址等配置
  lib/
    metadata.ts           本地读取音频标签
    providers/            歌词数据源（LRCLIB、网易云）与扩展接口
    api.ts                Node 服务探测与令牌管理
    extras.ts             翻译 / 罗马音与歌词逐行对齐
    search.ts match.ts    搜索、缓存、排序
    lrc.ts                LRC / 逐字 / SRT 解析与导出
    cache.ts              IndexedDB 缓存
  i18n/                   i18n（自动注册语言文件）
  composables/            主题、提示、播放计时等
  directives/             按钮水波纹、自定义提示气泡
  components/             UI 组件
```
