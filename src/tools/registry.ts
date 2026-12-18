import type { LabTool } from './types';
import { AssistantTool } from './assistant/AssistantTool';
import { IcpMsCalibrationTool } from './icp-ms-calibration/IcpMsCalibrationTool';
import { MergeTool } from './merge/MergeTool';
import { QcTool } from './qc/QcTool';
import { TeqTool } from './teq/TeqTool';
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
  {
    id: 'teq',
    name: '戴奧辛 TEQ 計算機',
    description: '上傳戴奧辛同源物檢測結果（Excel / CSV），依 WHO 2005 TEF 計算各樣品 LB / MB / UB 總毒性當量（TEQ）與回收率品管檢核',
    component: TeqTool,
  },
  {
    id: 'qc',
    name: 'QC 品管管制圖',
    description: '上傳日常品管回收率紀錄（Excel / CSV），以前 20 筆建立基準線（平均值與 ±2SD／±3SD），繪製互動式管制圖並自動檢核失控與趨勢異常',
    component: QcTool,
  },
  {
    id: 'assistant',
    name: '實驗室小助手',
    description: 'AI 實驗室導覽與分析小幫手，隨時解答工具操作步驟、Excel / CSV 欄位格式、TEQ／QC 計算公式與品管名詞疑問',
    component: AssistantTool,
  },
];
