# 湖山之间 · 杭州旅行地图

以手绘地图探索杭州的景点、美食和摩旅路线。适配手机与电脑。仓库提供独立的 Cloudflare Workers 入口，使用 D1 保存账号、收藏和相册索引，用 R2 存储用户发布的照片。

## 功能

- 按区县筛选并查看边界。放大地图显示附近景点，清除区县时保留视角。
- 点击景点查看相册、大图和摄影署名。登录后可以公开发布和删除自己的照片。
- 本机保存游客收藏、已去、待去和路线。登录后可选择将本机记录合并到个人账号。
- 使用用户名、邮箱和密码直接注册，登录时可填写用户名或邮箱。邮箱用于标识账号，无需验证。公开照片使用单独的昵称。
- 注册和重置密码后会显示一次恢复码。请将它保存在密码管理器中，忘记密码时用邮箱和恢复码重置。重置后旧恢复码和所有旧会话失效，原有收藏保留。仅凭邮箱无法重置密码。

## 本地运行

使用 Node.js 22.13 或更高版本，在仓库根目录执行以下命令。

```sh
npm ci
npm run db:local
npm run dev
```

打开终端打印的本地网址。修改数据库表后需重新执行本地迁移。

```sh
npm test
npm run check
```

自动化测试在 Miniflare 内使用临时数据库，覆盖直接注册、登录、重复账号、恢复码、退出和跨账号数据隔离。注册和登录不需要外部服务或密钥。构建检查只进行部署预演。

邮箱以小写形式保存在私有账号表中，账号服务不会发送邮件，也不以邮箱所有权作为身份凭据。密码使用独立盐和 scrypt 计算摘要。恢复码与会话令牌只保存摘要。会话有效期 7 天，退出后立即失效。

## 独立部署

1. 在自己的 Cloudflare 账号创建 D1 数据库和 R2 存储桶。按实际资源修改 `wrangler.jsonc` 的数据库 ID 和资源名，绑定名保持 `DB`、`BUCKET`。
2. 执行 `npx wrangler d1 migrations apply DB --remote` 后，执行 `npx wrangler deploy`。
3. 使用 HTTPS 测试完整注册、登录、收藏、退出和照片发布。公开运营前请根据实际需求配置费用告警、注册防刷、内容审核与隐私告知。

## 数据与素材

- 萧山天路的[戴村冬日骑行](https://hushan-hangzhou-6m8k.zanyjive256.chatgpt.site/?ride=daicun)相册收录了 [ez 的小红书笔记](https://www.xiaohongshu.com/explore/6b2bed8e000000001203d97f)中的 14 张照片，摄影作品权利归原作者所有。路线根据照片地标和[戴村线路报道](https://ori.hangzhou.com.cn/ornews/content/2026-03/29/content_9198615.htm)整理，站点及顺序供参考，原帖未附 GPS 轨迹。

- 地图基于 [OpenFreeMap](https://openfreemap.org/)、[OpenMapTiles](https://openmaptiles.org/) 和 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，地形来自 [Mapzen](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)，区县轮廓来自阿里云 DataV。
- 照片来源、作者和许可信息见 [景点数据](public/data.js) 和相册署名。部分图片经过缩放和格式转换。各项素材依原作者许可使用，转载时请保留相应署名与许可。
- [字体许可](public/font-license.txt) · [图标许可](public/icons-license.txt)。高德榜单为收录时的快照，地图路线仅供游览参考。
- 仓库不含线上用户数据、上传照片、托管平台凭据或账号密钥。
