import type { LabTool } from './types';
import { IcpMsCalibrationTool } from './icp-ms-calibration/IcpMsCalibrationTool';
import { MergeTool } from './merge/MergeTool';
import { UnitsTool } from './units/UnitsTool';

/**
 * 全站工具註冊清單
 * 之後每週新增小工具時：
 * 1. 在 src/tools/<tool-id>/ 建立新工具元件與純計算邏輯
 * 2. 在此檔案 import 並加入 TOOLS 陣列即可，首頁與路由會自動更新
 */
export const TOOLS: LabTool[] = [
  {
    id: 'units',
    name: '稀釋與單位換算',
    description: '上傳 Excel / CSV 批次數據，自動統一單位並依樣品類型換算報告濃度（水樣報 µg/L，土壤與食品報 mg/kg）',
    component: UnitsTool,
  },
  {
    id: 'icp-ms-calibration',
    name: 'ICP-MS 檢量線計算機',
    description: '上傳 Excel / CSV 或手動輸入標準品與樣品 CPS 訊號，計算線性回歸、R²、%RE 與樣品回推濃度',
    component: IcpMsCalibrationTool,
  },
  {
    id: 'merge',
    name: '多批次結果彙整',
    description: '一次匯入多份農藥殘留批次檔，自動對應不同欄位與農藥寫法，產出彙整總表與超過容許量清單',
    component: MergeTool,
  },
];
