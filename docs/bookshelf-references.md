# 书架交互参考

2026-11-03：参考项目下载保存在 `C:/Users/user/Music/阅读器网页/references/`，没有加入网站发布目录，也没有安装为 Codex Skill。

- [petargyurov/virtual-bookshelf](https://github.com/petargyurov/virtual-bookshelf)：Unlicense。借鉴以书背、垂直封面、书顶构成立体书的 CSS 结构；本站针对中文书名、标签分区和原有封面映射重新实现。
- [kat3samsin/simpleshelf](https://github.com/kat3samsin/simpleshelf)：package.json 声明 MIT，仓库未附独立 LICENSE 文件。用于研究书背悬停露出封面的交互，没有复制源代码或引入依赖。
- [MengTo/complete-shelf](https://github.com/MengTo/complete-shelf)：下载时未发现 LICENSE 文件。仅作为材质层次和空间过渡的视觉参考，没有复制代码、图片、音频或字体。

网站实现位于 `bookshelf.js` 与 `bookshelf.css`。继续从既有 WORKS、catalog、work-excerpts 与封面映射读取数据，未增加网络服务或第三方运行时。配色、厚度和倾斜由作品 ID 稳定决定，筛选不会让外观随机变化。
