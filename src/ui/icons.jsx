const I = path => () =>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square">
    {path}
  </svg>

export const HomeIcon = I(<path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z" />)
export const SendIcon = I(<path d="M7 17L17 7M9 7h8v8" />)
export const ReceiveIcon = I(<path d="M17 7L7 17M15 17H7V9" />)
export const SelfIcon = I(<><path d="M4 9a7 7 0 0 1 12-4l2 2" /><path d="M20 15a7 7 0 0 1-12 4l-2-2" /><path d="M18 3v4h-4M6 21v-4h4" /></>)
export const MoreIcon = I(<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3" />)
export const EyeIcon = I(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></>)
export const FilterIcon = I(<path d="M3 5h18l-7 8v6l-4-2v-4L3 5z" />)
export const ScanIcon = I(<><path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4" /><rect x="8" y="8" width="8" height="8" /></>)
export const CameraIcon = I(<><path d="M4 7h3l2-3h6l2 3h3v13H4V7z" /><circle cx="12" cy="13" r="4" /></>)
export const ExternalIcon = I(<><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>)
