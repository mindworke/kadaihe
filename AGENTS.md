# 卡带盒协作约定

- ChatGPT、Codex 和本地开发统一使用 `mindworke/kadaihe` 的 `latest-source` 分支。开始前拉取该分支的最新提交，从其中的完整项目继续开发。
- 每次 App 更新都提交对应源码和测试改动，运行 `npm test` 与 `bash build.sh` 后同步到 `latest-source`。同步前检查远端提交，保留其他协作者的改动，使用普通推送。GitHub 的正式发布和 `main` 由维护者单独管理。
- `app/` 包含可构建的 Android 工程，包括卡带柜、主机和配件仓、封面库和备份等功能。修改版本时同时检查 `app/AndroidManifest.xml` 和设置页显示的版本。
- 交付前检查待提交文件。签名密钥、密码、访问令牌、用户备份、构建产物和机器专用 SDK 放在版本控制之外。发布签名通过本地环境变量传给构建脚本。
