# Get Lyrics

上传音乐文件（或手动填写信息），搜索歌词并下载 LRC 等歌词文件的纯静态网页。

- **本地解析元数据**：使用 [music-metadata](https://github.com/Borewit/music-metadata) 在浏览器内读取 MP3 / FLAC / M4A / OGG / OPUS / WAV / APE 等格式的标签、时长、封面，文件不会上传；无标签时根据文件名（`歌手 - 歌名`）推测，并会修复 CJK 软件常见的乱码标签。
- **歌词数据源**：[LRCLIB](https://lrclib.net)（lrcget 使用的同一数据库），结构化搜索与关键词搜索并行，再按歌名 / 歌手 / 专辑相似度与时长差综合排序，标出最佳匹配。
- **导出格式**：LRC（逐行）、增强 LRC（逐字卡拉 OK，来自 LRCLIB 的 word-sync 数据）、SRT 字幕、纯文本；可写入 `[ti][ar][al][length]` 标签，可整体调整时间偏移；文件名默认与音频文件同名，放在同一目录即可被播放器自动加载。
- **预览**：加载了音频时直接播放本地文件并同步高亮（逐字填充），未加载音频时用静音计时器预览时间轴；点击任意行跳转。
- **缓存**：搜索结果缓存在浏览器 IndexedDB（7 天），重复搜索即时返回；页脚可一键清除。
- **体验**：亮 / 暗主题（跟随系统，切换时有圆形扩散动画）、中 / 英 / 日三语、全局拖放、键盘快捷键（`/` 聚焦歌名、`Enter` 搜索、`Space` 播放）、移动端底部抽屉。所有弹窗 / 下拉 / 提示 / 开关均为自定义组件，不使用 `alert`、原生 `<select>` 或 `title` 提示。

## 为什么不需要后端

LRCLIB 的 API 支持 CORS（并允许 `Lrclib-Client` 标识头），浏览器可以直接请求；元数据解析也在本地完成。因此整个站点可以编译为纯静态文件部署在任意静态托管上，缓存放在用户浏览器中（IndexedDB）。

如果以后想接入网易云 / QQ 音乐 / Musixmatch 等需要绕过 CORS 的数据源（参考 sunamu 的封装），实现 `src/lib/providers/types.ts` 中的 `LyricsProvider` 接口并在 `src/lib/providers/index.ts` 中注册即可，这类数据源需要配一个简单的代理。

## 开发与构建

```bash
npm install
npm run dev       # 本地开发
npm run build     # 类型检查 + 输出静态网页到 dist/
npm run preview   # 预览构建结果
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
src/
  App.vue                 布局（≥1200px 三栏；更窄时预览为侧边 / 底部抽屉）
  store.ts                全局状态与搜索流程
  config.ts               仓库地址等配置
  lib/
    metadata.ts           本地读取音频标签
    providers/            歌词数据源（LRCLIB）与扩展接口
    search.ts match.ts    搜索、缓存、排序
    lrc.ts                LRC / 逐字 / SRT 解析与导出
    cache.ts              IndexedDB 缓存
  i18n/                   i18n（自动注册语言文件）
  composables/            主题、提示、播放计时等
  directives/             按钮水波纹、自定义提示气泡
  components/             UI 组件
```
