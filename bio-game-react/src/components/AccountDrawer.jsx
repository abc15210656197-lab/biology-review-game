import { useState } from 'react'
import { Cloud, X } from 'lucide-react'
import AccountPanel from './AccountPanel.jsx'

export default function AccountDrawer() {
  const [open, setOpen] = useState(false)

  function notifyDataChanged() {
    window.dispatchEvent(new CustomEvent('bioGame:dataChanged'))
  }

  return (
    <>
      <button type="button" className="account-dock-button" onClick={() => setOpen(true)}>
        <Cloud size={18} />
        <span>云存档</span>
      </button>

      {open && (
        <div className="account-drawer-layer">
          <button type="button" className="account-drawer-backdrop" aria-label="关闭账号面板" onClick={() => setOpen(false)} />
          <aside className="account-drawer" aria-label="账号云存档">
            <div className="account-drawer-head">
              <span>账号云存档</span>
              <button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label="关闭">
                <X size={18} />
              </button>
            </div>
            <AccountPanel onDataChanged={notifyDataChanged} />
          </aside>
        </div>
      )}
    </>
  )
}
