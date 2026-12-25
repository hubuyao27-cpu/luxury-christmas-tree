# Luxury Interactive 3D Christmas Tree

基于 Vite + TypeScript + Three.js 的奢华交互式 3D 粒子圣诞树，包含 6.5 秒星尘汇聚开场、极光流星雨、双螺旋能量丝带、星轨魔法底座、3D 物理烟花、仙女棒光标涟漪、拍立得照片墙、Web Audio 圣诞八音盒与按需 MediaPipe AI 手势控制。

## 本地运行

```bash
npm install
npm run dev
```

## 验证与构建

```bash
npm run typecheck
npm run test
npm run build
```

## 发布到 GitHub Pages（获取公网 `https://` 链接）

1. 在 GitHub 新建一个 **Public** 仓库（例如 `luxury-christmas-tree`），不要勾选初始化 README / `.gitignore`。
2. 在本项目目录执行：

```bash
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

3. 打开仓库 **Settings → Pages → Build and deployment**，将 **Source** 设为 **GitHub Actions**。
4. 在 **Actions** 页等待 `Deploy to GitHub Pages` 完成后，即可通过以下永久 `https://` 链接转发给朋友（支持手机浏览器与 HTTPS 摄像头 AI 手势）：

```text
https://<你的用户名>.github.io/<仓库名>/
```

> 提示：打开后点击底部「祝福卡」→「复制专属分享链接」，即可生成带 `#title=&to=&from=&msg=&theme=` 参数的个性化贺卡链接。

## 快捷键

- `R`：重播 6.5s 星辰汇聚开场
- `V`：切换 4 组电影运镜（经典全景 / 仰望极光 / 流光特写 / 星河俯瞰）
- `F`：燃放双侧 3D 烟花（也可双击夜空任意处定点燃放）
- `Space`：切换圣诞树 / 三旋臂星河形态
- `1 / 2 / 3`：切换三套主题配色
- `M`：播放 / 暂停圣诞八音盒
- `H`：隐藏 / 显示控制栏（纯净观赏模式）
