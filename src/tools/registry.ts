import type { LabTool } from './types';

/**
 * 全站工具註冊清單
 * 之後每週新增小工具時：
 * 1. 在 src/tools/<tool-id>/ 建立新工具元件與純計算邏輯
 * 2. 在此檔案 import 並加入 TOOLS 陣列即可，首頁與路由會自動更新
 */
export const TOOLS: LabTool[] = [
  // 範例：
  // {
  //   id: 'icp-ms-calibration',
  //   name: 'ICP-MS 檢量線計算機',
  //   description: '上傳 Excel / CSV 計算線性回歸、R² 與樣品回推濃度',
  //   component: IcpMsCalibrationTool,
  // },
];
