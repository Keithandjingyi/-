# 冬日手势相册

冬日手势相册是一款 Windows 桌面应用。它把本地照片放入带雪景、星尘和礼盒的三维圣诞树场景，支持鼠标和摄像头手势操作。

[下载 Windows x64 便携版](https://github.com/Keithandjingyi/-/releases/latest)。完整解压后双击 `冬日相册.exe`。

## 界面预览

![展开后的冬日相册，照片和礼盒围绕发光的圣诞树](docs/screenshots/album-orbit.jpg)

| 圣诞树 | 展开瞬间 |
| --- | --- |
| ![雪景中的圣诞树和彩灯](docs/screenshots/christmas-tree.jpg) | ![相框和礼盒随星尘飞出](docs/screenshots/album-opening.jpg) |

截图中的示例照片来自 [Pexels](https://www.pexels.com/license/)。

## 使用方法

1. 点击「选择照片文件夹」，读取 JPG、PNG 或 WebP 照片。可以选择是否包含子文件夹。
2. 点击相框查看原图，也可以开启摄像头使用手势。
3. 点击「加载音乐」，选择电脑上的音频作为循环播放的背景音乐。

| 手势 | 操作 |
| --- | --- |
| 张开手掌 | 展开相册 |
| 食指指向相框 | 让相框暂停移动和旋转 |
| 拇指和食指捏合、松开 | 放大原图、结束预览 |
| 握拳 | 回到圣诞树 |
| 手掌左拨、右拨 | 下一页、上一页 |

100 张以内同屏展示，超过 100 张时每页最多 100 张。照片、音乐和摄像头画面在本机处理。

## 从源码运行

需要 Windows x64、Node.js 22.12 或更新的受支持版本，以及 npm。首次安装依赖和构建需要联网，构建脚本会下载并校验 MediaPipe 手部识别模型。

~~~powershell
npm ci
npm start
~~~

如果下载模型超时，可以从已解压的 Windows 便携版复制 `resources/app/dist/hand_landmarker.task` 到源码目录下的 `assets/hand_landmarker.task`，再运行 `npm start`。

运行手势单元测试：

~~~powershell
npm test
~~~

打包 Windows x64 便携版：

~~~powershell
npm run package:win
~~~

打包生成`冬日相册-win-x64` 文件夹。分享便携版时，请保留整个文件夹。接收者解压后双击`冬日相册.exe` 即可运行。

## 技术栈

- Electron 负责桌面窗口和本地文件访问。
- Three.js 负责三维场景、粒子和相框动画。
- MediaPipe Hand Landmarker 负责在本机识别手部关键点。
