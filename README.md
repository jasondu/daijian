# 戴见 · DAIJIAN

在移动浏览器上预览和搭配手饰。滑动切换五个动态镜头，进入试戴页后可以叠戴戒指和腕饰、切换光线、放大细节，并导出 PNG。

[动态主页](https://jasondu.github.io/daijian/) · [项链试戴](https://daijian.wxa.net.cn/necklace/) · [手饰试戴](https://jasondu.github.io/daijian/try-on/) · [拆分图层](https://jasondu.github.io/daijian/layers/) · [4K 原图](https://jasondu.github.io/daijian/studio-4k/)

## 在手机上使用

1. 在「手饰试戴」里选择「添加手饰」，上传手饰照片。多件手饰可以点选或手动框选。
2. 「快速试戴」在本机处理。选择位置后可以拖动、缩放、旋转、擦边，再点「加入并佩戴」。
3. 「AI 识别图中饰品」使用 DeepSeek V4.1 Flash。「AI 佩戴 · 4K」使用 Nano Banana 3 生成佩戴图，再拆出饰品与阴影。「用我的手试戴」支持上传自己的手照。
4. 生成被打断时，可从「继续添加」或[恢复入口](https://jasondu.github.io/daijian/try-on/?resume=1)查询原任务。如果提交结果未知，请先核对 Kie 的任务记录，避免重复扣费。

## 数据和费用

- 这是静态网页，预览使用 840 × 362 的 WebP 手模和独立的高分辨率首饰素材。自定义手饰、图层和任务进度保存在当前设备的浏览器里。更换浏览器、清除网站数据或结束无痕会话可能导致数据不可用。重要图片请单独下载。
- 手动试戴无需密钥。使用 AI 需自行输入 Kie API Key 并确认。网页只在当前页面使用密钥，不把它写入持久化存储。计费按 Kie 实际调用为准。
- AI 请求从浏览器直接发往 Kie 的接口和上传服务，涉及所选照片或框选区域。只上传有权使用的图片。API 和结果域名需要允许浏览器跨域访问。遇到网络限制时仍可使用本地试戴。
- 代码仓库和 Pages 网站均为公开资源。请勿将密钥、私有任务记录或用户上传的照片提交到仓库。

## 开发与发布

源代码和资源在 `docs/`，无需打包。使用 HTTPS 或本机 localhost 访问，以便浏览器使用 Web Crypto 和 IndexedDB。

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

打开 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。运行自动化测试需要 Node.js 22.13+，在仓库根目录执行 `npm install` 和 `npm test`。测试使用模拟的 AI 响应，无需密钥。

- `docs/player.js` 控制视频、镜头切换和帧图降级。
- `docs/studio.js`、`docs/wardrobe.js` 和 `docs/jewels.js` 处理搭配、手饰上传和导出。
- `docs/services.js` 将页面操作分发给 `docs/lib/` 下的模型和任务处理模块。`docs/local-store.js` 负责本机存储和跨标签页的条件写入。
- GitHub Pages 发布目录为 `docs/` 的内容。可将该目录发布到 `gh-pages` 分支根目录，或在仓库 Settings → Pages 直接选择 `main` 分支的 `/docs`。

## 项链试戴

打开 `docs/necklace/`，选择单戴或叠戴，拖动项链或调整链长、位置、大小和角度。上传颈部照片时请让锁骨位于中央，预览会居中裁成方形。上传项链建议用纯色底或透明底正面图，框选可见链段，调节去底强度。自定义项链保存到浏览器 IndexedDB，快速试戴的个人照片仅供当前页面使用。导出 PNG 在本机完成。选择一条项链或框选上传图后，点击 AI 多图层试戴。确认后发送颈部照片及参考图，先调用 nano-banana-3 生成 4K 佩戴图，再调用 nano-banana-3-layer-decomposition 拆出底图、阴影和项链。两次调用分别计费。三张原图含人像均保存在本机，调整位置面板可使用 AI 底图、开关阴影、导出透明项链层或删除整组。中断后可继续查询。内置款无生成素材时使用本地快速预览。
