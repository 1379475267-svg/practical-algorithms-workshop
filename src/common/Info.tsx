import type { ComponentChildren } from 'preact'
import { Modal } from './ui.tsx'

declare const __THIRD_PARTY__:string
export function Help({title,close,children}:{title:string;close:()=>void;children:ComponentChildren}){
  return <Modal title={title} onClose={close} desc="使用说明与数据口径" foot={<button class="btn primary" onClick={close}>知道了</button>}>
    <div class="prose">
      {children}
      <h3>文件与隐私</h3>
      <p>本页不发起网络请求。内容只保留在当前页面，刷新或关闭前请从「文件」导出完整 JSON。请用站点、批次或汇总数字，避免录入个人身份信息。打印时可在系统对话框选择保存为 PDF。</p>
      <h3>研发说明</h3>
      <p>计算在本机浏览器内完成。随附源码包含算法说明、测试数据、复现命令和第三方组件许可。</p>
      <details class="paste"><summary>开源组件许可</summary><pre style="white-space:pre-wrap;font-size:11px;line-height:1.6">{__THIRD_PARTY__}</pre></details>
    </div>
  </Modal>
}
