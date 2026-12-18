export interface ToolQuickGuide {
  toolId: string;
  toolName: string;
  prompts: string[];
}

export const TOOL_QUICK_GUIDES: Record<string, ToolQuickGuide> = {
  units: {
    toolId: 'units',
    toolName: '稀釋與單位換算',
    prompts: [
      '這個工具要上傳哪些必要欄位？',
      '水樣與土壤樣品的報告單位有什麼不同？',
      '遇到異常列要怎麼檢查原因？',
    ],
  },
  'icp-ms-calibration': {
    toolId: 'icp-ms-calibration',
    toolName: 'ICP-MS 檢量線計算機',
    prompts: [
      '內標訊號（IS CPS）是做什麼用的？',
      '一般線性回歸與強迫過原點怎麼選？',
      'R² 要大於多少才算合格？%RE 是什麼？',
    ],
  },
  merge: {
    toolId: 'merge',
    toolName: '多批次結果彙整',
    prompts: [
      '可以一次上傳多份批次檔嗎？',
      '什麼是 <LOQ？超過容許量清單怎麼看？',
      '怎麼換成我們自己的容許量標準？',
    ],
  },
  teq: {
    toolId: 'teq',
    toolName: '戴奧辛 TEQ 計算機',
    prompts: [
      'LB、MB、UB 三種 TEQ 有什麼差別？',
      '13C Recovery (%) 超出 40%–130% 會怎樣？',
      '怎麼使用自訂的 TEF 權重表？',
    ],
  },
  qc: {
    toolId: 'qc',
    toolName: 'QC 品管管制圖',
    prompts: [
      '前 20 筆基準線與 ±2SD / ±3SD 怎麼算？',
      '哪些情況會被判定為「失控」或「警告」？',
      '管制圖可以下載成圖片嗎？',
    ],
  },
  admin: {
    toolId: 'admin',
    toolName: '會員管理',
    prompts: [
      '同事註冊後為什麼不能馬上登入？',
      '怎麼幫同事核准或重設密碼？',
      '如果我自己忘記管理員帳密怎麼辦？',
    ],
  },
};

export const DEFAULT_QUICK_PROMPTS: string[] = [
  '這個工具箱有哪些功能？新手建議從哪裡開始？',
  '戴奧辛 TEQ 裡的 LB、MB、UB 是什麼意思？',
  'QC 管制圖的前 20 筆基準線怎麼看？',
  '我上傳的 Excel 檔案資料會公開給別人看到嗎？',
];

export function resolveContextFromPath(pathname: string): {
  toolId: string;
  toolName: string;
  prompts: string[];
} {
  if (pathname.startsWith('/tools/')) {
    const id = pathname.replace('/tools/', '').split('/')[0] || '';
    const guide = TOOL_QUICK_GUIDES[id];
    if (guide) {
      return guide;
    }
  }
  if (pathname.startsWith('/admin/users')) {
    return TOOL_QUICK_GUIDES.admin;
  }
  return {
    toolId: 'home',
    toolName: '工具箱首頁',
    prompts: DEFAULT_QUICK_PROMPTS,
  };
}
