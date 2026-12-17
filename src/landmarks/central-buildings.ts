import * as THREE from 'three';
import { LAND_Y } from '../config.ts';
import { Buf, KIND, KIND_FLOOD, hex, shade, unflat, ringCentre, signedArea, obb } from '../geo/buf.ts';
import { lightMaterial } from '../geo/materials.ts';
import { groundHeightAt } from './helpers.ts';
import { placeOwns } from './places/index.ts';
import {
  type RingMetrics,
  type LightCollector,
  createLightCollector,
  ringMetrics,
  offsetRing,
  shrinkRing,
  localPt,
  localBox,
  boxInsideRing,
  drawBasePlinth,
  drawEdgeColonadeDetails,
  drawCentralGlassTower,
  drawCourtyardPitchedRoof,
} from './central-helpers.ts';

type BuilderKind =
  | 'morin'
  | 'imperial'
  | 'indochine_palace'
  | 'la_residence'
  | 'silk_path'
  | 'truong_tien_plaza'
  | 'post_office'
  | 'learning_center'
  | 'city_hall'
  | 'cultural_hall'
  | 'muong_thanh'
  | 'century_riverside'
  | 'huong_giang'
  | 'senna'
  | 'midtown'
  | 'alba'
  | 'hospital_modern'
  | 'hospital_colonial'
  | 'song_platform'
  | 'thanh_uy'
  | 'city_library'
  | 'univ_intl'
  | 'huecit'
  | 'youth_center'
  | 'univ_modern'
  | 'pastoral_center'
  | 'francis_xavier'
  | 'lieu_quan'
  | 'caodai_temple'
  | 'arena_dome'
  | 'thuanhoa_civic'
  | 'petrol_station'
  | 'book_pavilion'
  | 'brand_cafe'
  | 'acb_bank'
  | 'dien_may_xanh'
  | 'pagoda_hall'
  | 'heritage_mansion'
  | 'hue_shophouse'
  | 'school_colonial'
  | 'school_shed'
  | 'modern_campus'
  | 'stadium_stand'
  | 'avd_civic'
  | 'music_academy'
  | 'tu_hieu_hall'
  | 'market_hall'
  | 'museum_pavilion'
  | 'glass_tower';

interface CentralSpec {
  id: string;
  cx: number;
  cz: number;
  kind: BuilderKind;
  h?: number;
  variant?: number;
}

const CENTRAL_SPECS: CentralSpec[] = [
  { id: 'saigon_morin', cx: 152.7, cz: 248.2, kind: 'morin' },
  { id: 'imperial_hotel', cx: 212.6, cz: 390.7, kind: 'imperial' },
  { id: 'indochine_palace', cx: 984.1, cz: 839.0, kind: 'indochine_palace' },
  { id: 'la_residence', cx: -929.3, cz: 1083.2, kind: 'la_residence' },
  { id: 'silk_path', cx: -918.8, cz: 1246.5, kind: 'silk_path' },
  { id: 'truong_tien_plaza', cx: -113.2, cz: -212.7, kind: 'truong_tien_plaza' },
  { id: 'buu_dien_hue', cx: 154.1, cz: 447.1, kind: 'post_office' },
  { id: 'hoc_lieu_hue', cx: -115.3, cz: 500.4, kind: 'learning_center' },
  { id: 'ubnd_tp_hue', cx: -386.4, cz: 769.5, kind: 'city_hall' },
  { id: 'ubnd_rear_west', cx: -385.0, cz: 835.3, kind: 'heritage_mansion', h: 11.0, variant: 0 },
  { id: 'ubnd_rear_east', cx: -358.0, cz: 799.1, kind: 'heritage_mansion', h: 13.5, variant: 0 },
  { id: 'nha_van_hoa_hue', cx: -364.4, cz: -35.5, kind: 'cultural_hall' },
  { id: 'muong_thanh_hue', cx: 496.5, cz: -60.3, kind: 'muong_thanh' },
  { id: 'century_riverside', cx: 509.8, cz: -204.8, kind: 'century_riverside' },
  { id: 'huong_giang_hotel', cx: 598.2, cz: -236.8, kind: 'huong_giang' },
  { id: 'senna_hue', cx: 504.1, cz: 335.1, kind: 'senna' },
  { id: 'midtown_hue', cx: 587.6, cz: 49.1, kind: 'midtown' },
  { id: 'alba_hotel', cx: 684.5, cz: 416.8, kind: 'alba' },

  // Bệnh viện Trung ương Huế complex
  { id: 'bvtw_hightech_1', cx: -126.3, cz: 658.1, kind: 'hospital_modern', h: 32, variant: 1 },
  { id: 'bvtw_hightech_2', cx: -75.3, cz: 716.5, kind: 'hospital_modern', h: 32, variant: 2 },
  { id: 'bvtw_intl', cx: -199.3, cz: 827.0, kind: 'hospital_modern', h: 26.5, variant: 3 },
  { id: 'bvtw_block_4', cx: -263.8, cz: 914.6, kind: 'hospital_modern', h: 26.5, variant: 0 },
  { id: 'bvtw_block_5', cx: -112.0, cz: 774.4, kind: 'hospital_modern', h: 27, variant: 0 },
  { id: 'bvtw_block_6', cx: -133.9, cz: 845.8, kind: 'hospital_modern', h: 21.5, variant: 0 },
  { id: 'bvtw_block_7', cx: -244.2, cz: 783.5, kind: 'hospital_modern', h: 21.5, variant: 0 },
  { id: 'bvtw_ward_east', cx: -243.4, cz: 653.1, kind: 'hospital_modern', h: 16.5, variant: 4 },
  { id: 'bvtw_ward_historic', cx: -258.7, cz: 697.3, kind: 'hospital_colonial', h: 10 },
  { id: 'bvtw_clinic_curved', cx: -199.7, cz: 608.4, kind: 'hospital_modern', h: 18, variant: 1 },
  { id: 'bvtw_ward_center', cx: -203.5, cz: 755.5, kind: 'hospital_modern', h: 13, variant: 0 },
  { id: 'bvtw_hall_low', cx: -198.6, cz: 676.5, kind: 'hospital_modern', h: 5.5, variant: 0 },
  { id: 'bvtw_ward_east_tower', cx: -51.0, cz: 753.9, kind: 'hospital_modern', h: 24.5, variant: 2 },
  { id: 'bvtw_ward_9', cx: -155.7, cz: 712.9, kind: 'hospital_modern', h: 9.5, variant: 0 },
  { id: 'bvtw_ward_10', cx: -68.6, cz: 773.0, kind: 'hospital_modern', h: 11.5, variant: 0 },
  { id: 'bvtw_ward_north', cx: -128.0, cz: 591.3, kind: 'hospital_modern', h: 10.5, variant: 0 },
  { id: 'bvtw_ward_south', cx: -155.3, cz: 869.3, kind: 'hospital_modern', h: 9.0, variant: 0 },
  { id: 'bvtw_core_west', cx: -269.7, cz: 671.5, kind: 'hospital_modern', h: 16.5, variant: 0 },
  { id: 'bvtw_annex_ne', cx: -84.6, cz: 675.3, kind: 'hospital_modern', h: 11.0, variant: 0 },

  // Commercial / Civic / Cultural / Academic anchors (Google Maps Phase 1 & 2)
  { id: 'song_platform', cx: 1143.4, cz: 823.5, kind: 'song_platform' },
  { id: 'thanh_uy_hue', cx: 707.3, cz: 763.0, kind: 'thanh_uy' },
  { id: 'thu_vien_hue', cx: 855.8, cz: 530.6, kind: 'city_library' },
  { id: 'khoa_quoc_te_dhh', cx: -816.6, cz: 1134.1, kind: 'univ_intl' },
  { id: 'huecit', cx: -769.1, cz: 1104.3, kind: 'huecit' },
  { id: 'tt_thanh_thieu_nhi', cx: -706.8, cz: 1066.5, kind: 'youth_center' },
  { id: 'dh_su_pham_1', cx: -153.1, cz: 1095.1, kind: 'univ_modern', h: 17 },
  { id: 'dh_su_pham_2', cx: -160.5, cz: 1177.7, kind: 'univ_modern', h: 27.5 },
  { id: 'tt_muc_vu', cx: -323.2, cz: 1358.9, kind: 'pastoral_center' },
  { id: 'phanxico_xavier', cx: 348.0, cz: 546.7, kind: 'francis_xavier' },
  { id: 'lieu_quan', cx: -121.6, cz: 399.9, kind: 'lieu_quan' },

  // Newly added Google-Maps-referenced central Huế landmarks
  { id: 'khong_gian_sach_hue', cx: 3.0, cz: 283.9, kind: 'book_pavilion' },
  { id: 'phuc_long_hue', cx: -147.2, cz: 602.5, kind: 'brand_cafe' },
  { id: 'bao_ton_di_tich_hue', cx: -566.9, cz: -350.2, kind: 'heritage_mansion', h: 13.5, variant: 0 },
  { id: 'thanh_that_cao_dai', cx: 944.9, cz: 797.8, kind: 'caodai_temple' },
  { id: 'nha_thi_dau_trung_tam', cx: 1486.7, cz: 371.8, kind: 'arena_dome' },
  { id: 'ubnd_thuan_hoa', cx: 1453.0, cz: 623.6, kind: 'thuanhoa_civic', h: 32.5, variant: 0 },
  { id: 'hcc_thuan_hoa', cx: 1456.9, cz: 665.1, kind: 'thuanhoa_civic', h: 16.5, variant: 1 },
  { id: 'so_cong_thuong', cx: 906.6, cz: 548.5, kind: 'modern_campus', h: 17.5, variant: 0 },
  { id: 'tue_tinh_duong_lien_hoa', cx: 895.8, cz: 462.6, kind: 'heritage_mansion', h: 13.5, variant: 1 },
  { id: 'chua_phu_hoi', cx: 812.8, cz: -277.3, kind: 'pagoda_hall' },
  { id: 'tinh_tam_vegan', cx: 764.3, cz: -350.1, kind: 'hue_shophouse', h: 11.5, variant: 0 },
  { id: 'hue_tours_corner', cx: 647.0, cz: -79.5, kind: 'hue_shophouse', h: 11.0, variant: 1 },
  { id: 'acb_bank_hue', cx: -552.7, cz: 151.1, kind: 'acb_bank' },
  { id: 'petrolimex_so_1', cx: 1063.8, cz: 1056.7, kind: 'petrol_station' },
  { id: 'thcs_nguyen_chi_dieu', cx: 335.9, cz: 875.9, kind: 'school_colonial', h: 16.0, variant: 2 },
  { id: 'phu_tung_thien_vuong', cx: 139.8, cz: 1352.7, kind: 'heritage_mansion', h: 6.2, variant: 2 },
  { id: 'dai_hoc_hue_hq', cx: -1003.1, cz: 1117.9, kind: 'school_colonial', h: 11.4, variant: 3 },
  { id: 'dai_hoc_hue_courtyard', cx: -998.6, cz: 1164.0, kind: 'modern_campus', h: 6.2, variant: 3 },
  { id: 'mieu_long_thuyen', cx: -949.3, cz: 420.2, kind: 'heritage_mansion', h: 4.5, variant: 3 },

  // Trường THPT Hai Bà Trưng heritage rose-cream campus
  { id: 'hbt_hieu_bo', cx: -466.3, cz: 817.7, kind: 'school_colonial', h: 11.5, variant: 0 },
  { id: 'hbt_truyen_thong', cx: -531.9, cz: 862.2, kind: 'school_colonial', h: 10.5, variant: 1 },
  { id: 'hbt_library', cx: -520.1, cz: 876.3, kind: 'school_colonial', h: 6.5, variant: 1 },
  { id: 'hbt_phong_hoc_1', cx: -471.3, cz: 935.6, kind: 'school_colonial', h: 13.0, variant: 1 },
  { id: 'hbt_phong_hoc_2', cx: -411.4, cz: 882.5, kind: 'school_colonial', h: 13.0, variant: 1 },
  { id: 'hbt_thuc_hanh', cx: -352.7, cz: 948.5, kind: 'school_colonial', h: 16.0, variant: 1 },
  { id: 'hbt_nha_thi_dau', cx: -404.0, cz: 1002.1, kind: 'modern_campus', h: 12.0, variant: 1 },
  { id: 'hbt_nha_choi', cx: -401.1, cz: 954.0, kind: 'school_colonial', h: 11.5, variant: 1 },
  { id: 'hbt_hoi_truong', cx: -379.2, cz: 978.6, kind: 'school_colonial', h: 9.0, variant: 1 },
  { id: 'hbt_canteen', cx: -355.8, cz: 928.2, kind: 'hue_shophouse', h: 5.0, variant: 2 },
  { id: 'hbt_nha_xe_1', cx: -424.5, cz: 846.7, kind: 'school_shed' },
  { id: 'hbt_nha_xe_2', cx: -506.0, cz: 919.4, kind: 'school_shed' },

  // Trường THPT Nguyễn Trường Tộ & Đại học Y Dược Huế campus blocks
  { id: 'thpt_nguyen_truong_to', cx: 338.4, cz: 389.3, kind: 'school_colonial', h: 26.0, variant: 2 },
  { id: 'dhyd_block_1', cx: -218.8, cz: 1095.5, kind: 'modern_campus', h: 28.0, variant: 2 },
  { id: 'dhyd_block_2', cx: -53.1, cz: 1044.9, kind: 'modern_campus', h: 19.0, variant: 2 },
  { id: 'dhyd_block_3', cx: -235.7, cz: 1126.1, kind: 'modern_campus', h: 19.0, variant: 0 },
  { id: 'dhyd_block_4', cx: -86.7, cz: 1119.2, kind: 'modern_campus', h: 20.5, variant: 2 },
  { id: 'dhyd_block_5', cx: -122.0, cz: 1105.2, kind: 'modern_campus', h: 19.5, variant: 3 },

  // Markets, Museums, Pagodas, Parish Churches & Civic Expansions across Huế
  { id: 'cho_an_cuu', cx: 1260.5, cz: 1254.6, kind: 'market_hall', h: 11.5, variant: 0 },
  { id: 'cho_vy_da', cx: 735.1, cz: -1548.4, kind: 'market_hall', h: 9.0, variant: 2 },
  { id: 'cho_phu_binh', cx: -1138.4, cz: -2115.0, kind: 'market_hall', h: 8.5, variant: 0 },
  { id: 'cho_truong_an', cx: -431.3, cz: 2832.6, kind: 'market_hall', h: 8.0, variant: 1 },
  { id: 'diem_phung_thi', cx: 76.7, cz: 212.0, kind: 'heritage_mansion', h: 12.0, variant: 0 },
  { id: 'ioc_hue_main', cx: 1416.7, cz: -940.2, kind: 'avd_civic', h: 14.8, variant: 1 },
  { id: 'ioc_hue_west', cx: 1423.9, cz: -917.5, kind: 'avd_civic', h: 10.0, variant: 2 },
  { id: 'ubnd_p_thuan_hoa', cx: -1908.2, cz: -59.9, kind: 'thuanhoa_civic', h: 10.5, variant: 1 },
  { id: 'ubnd_p_thuy_bieu', cx: -4770.3, cz: 2714.1, kind: 'thuanhoa_civic', h: 9.5, variant: 1 },
  { id: 'bhxh_hue', cx: 2559.3, cz: 47.7, kind: 'avd_civic', h: 11.0, variant: 1 },
  { id: 'nha_khach_41', cx: -1442.2, cz: 1257.8, kind: 'modern_campus', h: 17.0, variant: 0 },
  { id: 'pv_oil_south', cx: 1776.5, cz: 2029.0, kind: 'petrol_station' },
  { id: 'nha_tho_kim_long', cx: -2886.1, cz: 623.1, kind: 'francis_xavier' },
  { id: 'chua_thien_lam', cx: -1449.9, cz: 3392.3, kind: 'pagoda_hall' },
  { id: 'chua_tu_an', cx: -1148.1, cz: 3501.0, kind: 'pagoda_hall' },
  { id: 'chua_quang_minh', cx: -360.4, cz: 5547.4, kind: 'pagoda_hall' },
  { id: 'chua_tay_thien', cx: -552.6, cz: 4053.0, kind: 'pagoda_hall' },
  { id: 'chua_lien_hoa', cx: -1215.9, cz: 3459.2, kind: 'pagoda_hall' },
  { id: 'chua_chau_lam', cx: -1338.9, cz: 3528.8, kind: 'tu_hieu_hall', h: 8.5 },
  { id: 'dien_hon_chen', cx: -2768.9, cz: 5189.4, kind: 'pagoda_hall' },
  { id: 'truong_nghe_10', cx: -1162.3, cz: 3679.2, kind: 'modern_campus', h: 16.5, variant: 0 },
  { id: 'kttv_hue', cx: -1133.2, cz: 5161.7, kind: 'modern_campus', h: 11.4, variant: 2 },
  { id: 'manor_crown_a', cx: 1922.1, cz: 618.6, kind: 'glass_tower', h: 67.0, variant: 0 },
  { id: 'manor_crown_b', cx: 2060.3, cz: 616.0, kind: 'glass_tower', h: 67.0, variant: 3 },
  { id: 'avd_tower_east', cx: 2266.0, cz: 623.0, kind: 'glass_tower', h: 35.5, variant: 4 },
  { id: 'avd_tower_mid', cx: 2139.9, cz: 625.6, kind: 'glass_tower', h: 31.0, variant: 1 },
  { id: 'avd_landmark_80', cx: 3014.2, cz: 635.5, kind: 'glass_tower', h: 48.0, variant: 5 },
  { id: 'xuanphu_b', cx: 1740.7, cz: 2788.9, kind: 'glass_tower', h: 27.5, variant: 6 },
  { id: 'xuanphu_a', cx: 1785.3, cz: 2852.4, kind: 'glass_tower', h: 21.0, variant: 7 },
  { id: 'xuanphu_c', cx: 1753.3, cz: 2714.8, kind: 'glass_tower', h: 19.5, variant: 2 },
  { id: 'xuanphu_d', cx: 1680.7, cz: 2749.7, kind: 'glass_tower', h: 23.0, variant: 4 },
  { id: 'xuanphu_main', cx: 1281.4, cz: 2933.6, kind: 'glass_tower', h: 24.5, variant: 1 },
  { id: 'vy_da_civic_n', cx: 1430.3, cz: -1291.1, kind: 'modern_campus', h: 24.0, variant: 0 },
  { id: 'vy_da_res_1', cx: 1668.5, cz: -2888.3, kind: 'glass_tower', h: 29.5, variant: 5 },
  { id: 'vy_da_res_2', cx: 1661.8, cz: -3033.9, kind: 'glass_tower', h: 29.0, variant: 6 },

  // High-rise central commercial / bank / hotel / office towers (Hùng Vương - Lê Lợi - Lý Thường Kiệt - Bà Triệu - Tố Hữu)
  { id: 'tower_hv_65', cx: 298.0, cz: 341.9, kind: 'glass_tower', h: 65, variant: 0 },
  { id: 'tower_dongda_58', cx: 300.9, cz: 545.8, kind: 'glass_tower', h: 58, variant: 1 },
  { id: 'tower_ngasau_52a', cx: 600.6, cz: 463.3, kind: 'glass_tower', h: 52, variant: 2 },
  { id: 'tower_ngasau_52b', cx: 604.2, cz: 482.4, kind: 'glass_tower', h: 52, variant: 3 },
  { id: 'tower_leloi_51', cx: 568.9, cz: -37.2, kind: 'glass_tower', h: 51, variant: 0 },
  { id: 'tower_leloi_49', cx: 565.1, cz: -42.8, kind: 'glass_tower', h: 49.2, variant: 2 },
  { id: 'tower_hht_49', cx: 243.5, cz: 276.8, kind: 'glass_tower', h: 49, variant: 1 },
  { id: 'tower_tcv_49', cx: 433.1, cz: 286.3, kind: 'glass_tower', h: 49, variant: 3 },
  { id: 'tower_hv_48', cx: 279.5, cz: 350.4, kind: 'glass_tower', h: 48.9, variant: 2 },
  { id: 'tower_hp_48', cx: 287.8, cz: 795.0, kind: 'glass_tower', h: 48, variant: 0 },
  { id: 'tower_bt_46', cx: 659.4, cz: 556.2, kind: 'glass_tower', h: 46.5, variant: 1 },
  { id: 'tower_ntp_45', cx: 652.4, cz: 376.9, kind: 'glass_tower', h: 45, variant: 3 },
  { id: 'tower_bt_44a', cx: 725.8, cz: 517.8, kind: 'glass_tower', h: 44.5, variant: 2 },
  { id: 'tower_cva_44', cx: 642.7, cz: -31.3, kind: 'glass_tower', h: 44.5, variant: 0 },
  { id: 'tower_bt_43', cx: 700.5, cz: 538.8, kind: 'glass_tower', h: 43.5, variant: 1 },
  { id: 'tower_hv_43a', cx: 915.4, cz: 921.1, kind: 'glass_tower', h: 43, variant: 3 },
  { id: 'tower_hv_43b', cx: 897.9, cz: 937.3, kind: 'glass_tower', h: 43, variant: 0 },
  { id: 'tower_ancuu_39', cx: 308.8, cz: 1320.7, kind: 'glass_tower', h: 39, variant: 2 },
  { id: 'tower_vts_37', cx: 706.2, cz: 56.5, kind: 'glass_tower', h: 37.5, variant: 1 },
  { id: 'tower_nh_37', cx: 71.0, cz: 869.6, kind: 'glass_tower', h: 37.5, variant: 3 },
  { id: 'tower_leloi_36', cx: 517.0, cz: -89.5, kind: 'glass_tower', h: 36.5, variant: 4 },
  { id: 'tower_dc_36', cx: 572.8, cz: 166.3, kind: 'glass_tower', h: 36, variant: 0 },
  { id: 'tower_bennghe_35', cx: 1052.4, cz: -59.0, kind: 'glass_tower', h: 35.5, variant: 2 },
  { id: 'tower_tcv_34', cx: 404.6, cz: 211.5, kind: 'glass_tower', h: 34, variant: 1 },
  { id: 'tower_ph_33', cx: 615.6, cz: -141.8, kind: 'glass_tower', h: 33.5, variant: 3 },
  { id: 'tower_hvh_33', cx: 485.6, cz: 473.7, kind: 'glass_tower', h: 33.5, variant: 0 },
  { id: 'tower_hvh_32', cx: 490.8, cz: 484.2, kind: 'glass_tower', h: 32.5, variant: 2 },
  { id: 'tower_ltk_29', cx: 263.3, cz: 616.9, kind: 'glass_tower', h: 29.5, variant: 5 },
  { id: 'tower_hv_29', cx: 308.0, cz: 321.7, kind: 'glass_tower', h: 29.5, variant: 6 },
  { id: 'tower_dapda_29', cx: 723.0, cz: -362.6, kind: 'glass_tower', h: 29.0, variant: 7 },
  { id: 'tower_nq_27', cx: -16.1, cz: 974.9, kind: 'glass_tower', h: 27.0, variant: 4 },
  { id: 'tower_tothu_27', cx: 795.6, cz: 850.7, kind: 'glass_tower', h: 27.0, variant: 5 },
  { id: 'tower_hbt_25', cx: 109.2, cz: 392.6, kind: 'glass_tower', h: 25.0, variant: 6 },
  { id: 'tower_lhp_25', cx: 13.9, cz: 709.7, kind: 'glass_tower', h: 25.0, variant: 7 },
  { id: 'tower_dd_24', cx: 282.3, cz: 689.0, kind: 'glass_tower', h: 24.0, variant: 5 },
  { id: 'tower_nq_22', cx: 664.3, cz: 710.9, kind: 'glass_tower', h: 22.5, variant: 6 },
  { id: 'tower_senna_21', cx: 500.6, cz: 279.6, kind: 'glass_tower', h: 21.5, variant: 7 },
  { id: 'tower_kdg_21', cx: 342.7, cz: 1040.5, kind: 'glass_tower', h: 21.5, variant: 4 },
  { id: 'tower_thuanhoa_21', cx: 937.4, cz: 976.9, kind: 'glass_tower', h: 21.6, variant: 5 },
  { id: 'tower_bt_20', cx: 777.8, cz: 621.3, kind: 'glass_tower', h: 20.0, variant: 6 },
  { id: 'tower_ltk_20', cx: 427.0, cz: 1002.4, kind: 'glass_tower', h: 20.5, variant: 7 },
  { id: 'tower_dd_20', cx: 305.9, cz: 907.4, kind: 'glass_tower', h: 20.5, variant: 4 },
  { id: 'tower_ntp_20', cx: 760.0, cz: 153.8, kind: 'glass_tower', h: 20.5, variant: 5 },
  { id: 'tower_tcv_20', cx: 457.9, cz: 314.6, kind: 'glass_tower', h: 20.5, variant: 6 },
  { id: 'tower_vts_19', cx: 651.9, cz: 144.8, kind: 'glass_tower', h: 19.5, variant: 7 },
  { id: 'tower_hp_19', cx: 547.4, cz: 1093.3, kind: 'glass_tower', h: 19.5, variant: 4 },
  { id: 'tower_bt_18', cx: 784.1, cz: 451.1, kind: 'glass_tower', h: 18.5, variant: 5 },
  { id: 'tower_lnn_18', cx: 470.6, cz: 67.2, kind: 'glass_tower', h: 18.0, variant: 6 },
  { id: 'tower_th_18', cx: 919.8, cz: 1071.1, kind: 'glass_tower', h: 18.0, variant: 7 },

  // Sân vận động Tự Do (Khán đài A, B, Đông, Tây)
  { id: 'svd_b', cx: 918.3, cz: 247.6, kind: 'stadium_stand', h: 18.0, variant: 0 },
  { id: 'svd_a', cx: 941.7, cz: 110.3, kind: 'stadium_stand', h: 10.0, variant: 1 },
  { id: 'svd_w', cx: 843.6, cz: 163.1, kind: 'stadium_stand', h: 5.5, variant: 2 },
  { id: 'svd_e', cx: 1022.0, cz: 193.4, kind: 'stadium_stand', h: 4.4, variant: 2 },

  // Khu Hành chính công TP. Huế — An Vân Dương (Võ Nguyên Giáp - Tố Hữu)
  { id: 'avd_tthcc_main', cx: 1988.7, cz: 459.7, kind: 'avd_civic', h: 28.0, variant: 0 },
  { id: 'avd_civic_1', cx: 1991.0, cz: 617.5, kind: 'avd_civic', h: 24.0, variant: 1 },
  { id: 'avd_civic_2', cx: 1927.3, cz: 675.3, kind: 'avd_civic', h: 20.0, variant: 2 },
  { id: 'avd_civic_3', cx: 2030.3, cz: 660.6, kind: 'avd_civic', h: 14.0, variant: 2 },
  { id: 'avd_civic_4', cx: 1959.9, cz: 753.3, kind: 'avd_civic', h: 18.0, variant: 2 },

  // Học viện Âm nhạc Huế (01 Lê Lợi)
  { id: 'music_rotunda', cx: -1095.2, cz: 1068.5, kind: 'music_academy', h: 15.0, variant: 0 },
  { id: 'music_main', cx: -1060.0, cz: 1104.0, kind: 'music_academy', h: 19.0, variant: 1 },
  { id: 'music_west', cx: -1234.2, cz: 1087.1, kind: 'music_academy', h: 18.0, variant: 1 },
  { id: 'music_south', cx: -1159.2, cz: 1175.0, kind: 'music_academy', h: 16.5, variant: 1 },

  // Trường ĐH Sư phạm Huế (34 Lê Lợi) heritage & classroom blocks
  { id: 'dhsp_colonial_1', cx: -285.9, cz: 1092.7, kind: 'school_colonial', h: 13.0, variant: 2 },
  { id: 'dhsp_colonial_2', cx: -262.2, cz: 1178.8, kind: 'school_colonial', h: 15.0, variant: 2 },
  { id: 'dhsp_hall_north', cx: -193.8, cz: 968.5, kind: 'modern_campus', h: 17.0, variant: 2 },

  // Chùa Từ Hiếu monastic halls (Lê Ngô Cát)
  { id: 'tuhieu_1', cx: -2480.7, cz: 3566.5, kind: 'tu_hieu_hall', h: 7.5 },
  { id: 'tuhieu_2', cx: -2498.6, cz: 3552.5, kind: 'tu_hieu_hall', h: 7.0 },
  { id: 'tuhieu_3', cx: -2520.1, cz: 3554.1, kind: 'tu_hieu_hall', h: 7.0 },
  { id: 'tuhieu_4', cx: -2546.9, cz: 3467.3, kind: 'tu_hieu_hall', h: 9.2 },
  { id: 'tuhieu_5', cx: -2620.8, cz: 3524.7, kind: 'tu_hieu_hall', h: 8.5 },
  { id: 'tuhieu_6', cx: -2650.0, cz: 3521.0, kind: 'tu_hieu_hall', h: 7.2 },
];

const MATCH_TOL_M = 2.0;

// Campus boundary polygons for suppressing stray procedural infill houses inside civic/school/hospital compounds
const UBND_CAMPUS_POLY: [number, number][] = [
  [-478.0, 769.0], [-377.7, 680.5], [-282.0, 790.0], [-380.0, 872.0],
];
const HBT_CAMPUS_POLY: [number, number][] = [
  [-574.0, 856.0], [-478.0, 770.0], [-383.0, 876.5], [-317.5, 951.4], [-270.0, 1005.5], [-368.0, 1097.0], [-383.0, 1086.5],
];
const BVTW_CAMPUS_POLY: [number, number][] = [
  [-370.5, 687.1], [-267.3, 580.2], [-222.9, 564.0], [-119.5, 569.0], [-54.5, 663.0],
  [11.0, 750.9], [-89.8, 842.5], [-167.8, 914.2], [-268.5, 1005.2], [-317.0, 951.0], [-265.1, 805.5],
];

function ptInPoly(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function centralSuppressesInfill(x: number, z: number): boolean {
  return ptInPoly(x, z, UBND_CAMPUS_POLY) || ptInPoly(x, z, HBT_CAMPUS_POLY) || ptInPoly(x, z, BVTW_CAMPUS_POLY);
}

export function matchCentralSpec(ring: number[][]): CentralSpec | null {
  const c = ringCentre(ring);
  let best: CentralSpec | null = null;
  let bestD = MATCH_TOL_M;
  for (const spec of CENTRAL_SPECS) {
    const d = Math.hypot(c[0] - spec.cx, c[1] - spec.cz);
    if (d < bestD) {
      bestD = d;
      best = spec;
    }
  }
  return best;
}

export function centralOwns(ring: number[][]): boolean {
  return matchCentralSpec(ring) !== null;
}

function makeSignCanvasTexture(
  bg: string,
  border: string,
  textCol: string,
  lines: [string, string?],
  accent = '#e6c25e',
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof ctx.fillText !== 'function') return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.fillStyle = textCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (lines[1]) {
    ctx.font = 'bold 50px Georgia, "Times New Roman", serif';
    ctx.fillText(lines[0], canvas.width / 2, canvas.height * 0.39);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(lines[1], canvas.width / 2, canvas.height * 0.72);
  } else {
    ctx.font = 'bold 54px Georgia, "Times New Roman", serif';
    ctx.fillText(lines[0], canvas.width / 2, canvas.height * 0.52);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addOrientedSignPlane(
  group: THREE.Group,
  wx: number,
  wy: number,
  wz: number,
  nx: number,
  nz: number,
  w: number,
  h: number,
  tex: THREE.CanvasTexture | null,
) {
  if (!tex) return;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.48,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(wx, wy, wz);
  mesh.rotation.y = Math.atan2(nx, nz);
  group.add(mesh);
}

// ---------------- Specific Google-Maps-referenced landmark builders ----------------

function buildSaigonMorin(S: Buf, lights: LightCollector, m: RingMetrics) {
  const cream = hex('#E8C574');
  const trim = hex('#f6f1e4');
  const plinth = hex('#c9bfae');
  const shutter = hex('#2D4A3E');
  const slateRoof = hex('#8C3B2B');
  const poolCol = hex('#4b8ca4');
  const deckCol = hex('#dfd5c0');
  const eaveH = 14.2;
  const ridgeH = 18.5;

  // Solid base courtyard terrace so cover.hit stays continuous
  drawBasePlinth(S, m, 0.85, plinth, deckCol, KIND.FLAT);

  const innerHole = shrinkRing(m.ring, 0.48, m.cx, m.cz);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, m.floorY + 0.85, m.floorY + eaveH, cream, shade(slateRoof, 0.85), {
    holes: [innerHole],
    topKind: KIND.TILE,
  });

  // 4-sided pitched French-colonial roof wrapping the courtyard block
  drawCourtyardPitchedRoof(S, m.ring, innerHole, m.floorY + eaveH, m.floorY + ridgeH, slateRoof, trim, shade(trim, 0.85));

  // Outer French colonial colonnade, pilasters, green shutters, wrap-around cornice
  drawEdgeColonadeDetails(S, m, m.floorY + 0.85, m.floorY + eaveH, {
    bayWidth: 4.4,
    pilasterCol: trim,
    shutterCol: shutter,
    trimCol: trim,
    shutterW: 1.5,
    floors: 4,
    arcadeH: 3.7,
    floodLight: lights.warm,
  });

  // Grand corner entrance pavilion facing Lê Lợi – Hùng Vương chamfer
  const neEdge = m.edges.reduce((best, e) => (e.mid[0] - e.mid[1] > best.mid[0] - best.mid[1] ? e : best), m.edges[0]);
  if (neEdge) {
    S.kind = KIND.PLAIN;
    const pc = [neEdge.mid[0] + neEdge.out[0] * 0.25, neEdge.mid[1] + neEdge.out[1] * 0.25];
    S.box(pc[0], pc[1], m.floorY + 0.85, m.floorY + 4.2, Math.min(10, neEdge.len * 0.65), 0.7, neEdge.ang, trim);
    S.box(pc[0], pc[1], m.floorY + eaveH - 0.1, m.floorY + eaveH + 1.8, Math.min(11, neEdge.len * 0.6), 0.8, neEdge.ang, trim);
    lights.gold.box(pc[0], pc[1], m.floorY + 4.2, m.floorY + 4.5, Math.min(8.5, neEdge.len * 0.55), 0.12, neEdge.ang, [1, 1, 1]);
  }

  // Inner courtyard garden pool & palm planters
  S.kind = KIND.PLAIN;
  S.box(m.cx, m.cz, m.floorY + 0.85, m.floorY + 1.02, 22, 10, m.box.a, deckCol);
  S.box(m.cx, m.cz, m.floorY + 1.02, m.floorY + 1.08, 19, 7.5, m.box.a, poolCol);
  for (const sx of [-13, 13]) {
    for (const sz of [-6.0, 6.0]) {
      const [px, pz] = localPt(m, sx, sz);
      S.cyl(px, pz, m.floorY + 0.85, m.floorY + 1.4, 0.9, 1.0, 8, plinth);
      S.cyl(px, pz, m.floorY + 1.4, m.floorY + 3.2, 0.22, 0.15, 6, hex('#6a5544'));
      S.cyl(px, pz, m.floorY + 3.0, m.floorY + 4.6, 1.6, 0.2, 8, hex('#4f7c3c'));
    }
  }
}

function buildImperialHotel(S: Buf, lights: LightCollector, m: RingMetrics) {
  const podiumCol = hex('#8E352E');
  const granite = hex('#7A2C26');
  const towerWall = hex('#F4EFE6');
  const goldTrim = hex('#D99B26');
  const glass = hex('#48667d');
  const roofCol = hex('#D99B26');
  const y0 = m.floorY;

  // 3-storey grand stone podium on exact OSM ring
  S.base = m.floorRise;
  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + 13.0, granite, podiumCol, { topKind: KIND.FLAT });
  S.prism(shrinkRing(m.ring, 1.0), y0 + 12.6, y0 + 13.6, goldTrim, shade(podiumCol, 0.85), { topKind: KIND.FLAT });

  drawEdgeColonadeDetails(S, m, y0, y0 + 12.6, {
    bayWidth: 5.2,
    pilasterCol: hex('#f2e9d2'),
    shutterCol: hex('#2d3e4a'),
    trimCol: goldTrim,
    floors: 3,
    arcadeH: 4.4,
    floodLight: lights.gold,
  });

  // Cruciform 16-storey symmetrical tower (strictly inside m.ring: 34 x 15 + 15 x 34)
  const wingL = Math.min(35, m.box.w * 0.78);
  const wingD = Math.min(15.5, m.box.d * 0.38);
  const shaftTop = y0 + 51.5;

  const arms: [number, number][] = [
    [wingL, wingD],
    [wingD, wingL * 0.92],
  ];
  S.kind = KIND.PLAIN;
  for (const [su, sv] of arms) {
    S.box(m.cx, m.cz, y0 + 13.0, shaftTop, su, sv, m.box.a, glass, { top: hex('#9a968c'), topKind: KIND.FLAT });
    // Vertical corner limestone piers
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        localBox(S, m, (sx * su) / 2, (sz * sv) / 2, y0 + 13.0, shaftTop + 0.5, 1.4, 1.4, towerWall);
      }
    }
    // Projecting horizontal imperial balcony bands every 2 floors
    for (let y = y0 + 16.5; y < shaftTop - 1.5; y += 6.8) {
      S.box(m.cx, m.cz, y - 0.25, y + 0.22, su + 0.55, sv + 0.55, m.box.a, towerWall);
      S.box(m.cx, m.cz, y + 0.22, y + 0.45, su + 0.58, sv + 0.58, m.box.a, goldTrim);
    }
  }
  // Core pier square
  S.box(m.cx, m.cz, y0 + 13.0, shaftTop + 0.4, wingD + 3.2, wingD + 3.2, m.box.a, towerWall);

  // Warm scattered tower window glow
  for (let y = y0 + 15.0; y < shaftTop - 3; y += 3.4) {
    lights.warm.box(m.cx, m.cz, y, y + 1.4, wingL + 0.12, 6.2, m.box.a, [1, 1, 1]);
    lights.warm.box(m.cx, m.cz, y, y + 1.4, 6.2, wingL * 0.92 + 0.12, m.box.a, [1, 1, 1]);
  }

  // Neo-Nguyễn double-tiered Royal Roof Crown (51.5 -> 60.0 m)
  S.box(m.cx, m.cz, shaftTop, shaftTop + 2.8, wingD + 2.0, wingD + 2.0, m.box.a, glass);
  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(m.cx, m.cz, wingD + 4.4, wingD + 4.4, m.box.a, shaftTop + 2.8, 3.0, roofCol, {
      flare: 0.42,
      over: 1.1,
      fascia: 0.28,
      fasciaCol: goldTrim,
      ridgeCol: hex('#f1d77a'),
      hips: true,
    });
    S.hip(m.cx, m.cz, wingD * 0.65, wingD * 0.65, m.box.a, shaftTop + 5.6, 2.9, shade(roofCol, 1.06), {
      flare: 0.45,
      over: 0.9,
      fascia: 0.24,
      fasciaCol: goldTrim,
      ridgeCol: hex('#f1d77a'),
      hips: true,
    });
  });
  S.kind = KIND.PLAIN;
  lights.gold.box(m.cx, m.cz, shaftTop + 2.3, shaftTop + 2.75, wingD + 2.3, wingD + 2.3, m.box.a, [1, 1, 1]);
  lights.red.box(m.cx, m.cz, y0 + 59.8, y0 + 60.3, 0.35, 0.35, 0, [1, 1, 1]);
}

function buildIndochinePalace(S: Buf, lights: LightCollector, m: RingMetrics) {
  const champagne = hex('#ede1c4');
  const ochre = hex('#d3b888');
  const trim = hex('#f5efe2');
  const bronze = hex('#4a3c32');
  const roofCol = hex('#7d4936');
  const y0 = m.floorY;

  // Stone podium + central U-courtyard deck
  drawBasePlinth(S, m, 0.9, hex('#c4b8a0'), hex('#dfd6c2'), KIND.FLAT);

  // U-shaped 17-vertex neoclassical tower body (0 -> 56.5 m) with neutral terrace deck under corner pavilions
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.9, y0 + 56.5, champagne, hex('#d4cdbe'), { topKind: KIND.FLAT, parapet: 0.6 });

  // Ground podium fascia & upper cornice ribs along all outer edges
  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    if (edge.len < 4) continue;
    const at = (along: number, out: number): [number, number] => [
      edge.p[0] + edge.tan[0] * along + edge.out[0] * out,
      edge.p[1] + edge.tan[1] * along + edge.out[1] * out,
    ];
    const midP = at(edge.len / 2, 0.1);
    S.box(midP[0], midP[1], y0 + 8.0, y0 + 8.8, edge.len, 0.24, edge.ang, trim);
    S.box(midP[0], midP[1], y0 + 55.6, y0 + 56.6, edge.len + 0.1, 0.28, edge.ang, trim);
    // Vertical ochre pilasters & recessed balcony rails every ~5m
    const bays = Math.max(1, Math.round(edge.len / 5.4));
    const bw = edge.len / bays;
    for (let k = 0; k <= bays; k++) {
      const pp = at(k * bw, 0.08);
      S.box(pp[0], pp[1], y0 + 0.9, y0 + 55.6, 0.52, 0.18, edge.ang, ochre);
    }
    for (let k = 0; k < bays; k++) {
      for (let y = y0 + 12.2; y < y0 + 54; y += 3.8) {
        const bp = at((k + 0.5) * bw, 0.08);
        S.box(bp[0], bp[1], y, y + 0.95, bw * 0.66, 0.14, edge.ang, bronze);
      }
    }
    if (edge.len >= 16) {
      const gp = at(edge.len / 2, 0.16);
      lights.gold.box(gp[0], gp[1], y0 + 55.8, y0 + 56.3, edge.len * 0.85, 0.06, edge.ang, [1, 1, 1]);
    }
  }

  // Three crowning hipped Indochine roof pavilions over the U-wings (56.5 -> 64.5 m)
  S.joined(() => {
    S.kind = KIND.TILE;
    const wingOffsets: [number, number, number, number][] = [
      [-m.box.w * 0.28, -m.box.d * 0.22, 22, 18],
      [m.box.w * 0.28, -m.box.d * 0.22, 22, 18],
      [0, m.box.d * 0.24, 34, 18],
    ];
    for (const [u, v, w, d] of wingOffsets) {
      const [px, pz] = localPt(m, u, v);
      S.box(px, pz, y0 + 56.5, y0 + 59.2, w - 2, d - 2, m.box.a, trim);
      S.hip(px, pz, w, d, m.box.a, y0 + 59.2, 5.3, roofCol, {
        flare: 0.3,
        over: 0.9,
        fascia: 0.25,
        fasciaCol: trim,
        ridgeCol: hex('#e5cb85'),
        hips: true,
      });
    }
  });
  S.kind = KIND.PLAIN;
  lights.red.box(m.cx, m.cz, y0 + 64.4, y0 + 64.9, 0.35, 0.35, 0, [1, 1, 1]);
}

function buildLaResidence(S: Buf, lights: LightCollector, m: RingMetrics) {
  // 1930s Streamline Moderne: low white stucco wings, wrap-around balconies and a shallow central bow.
  const whiteStucco = hex('#f5f2ea');
  const creamBand = hex('#eae4d3');
  const decoGlass = hex('#415866');
  const paleBlue = hex('#aebbc1');
  const railDark = hex('#2a3136');
  const y0 = m.floorY;
  const h = 11.8;

  drawBasePlinth(S, m, 0.75, hex('#cfc9ba'), creamBand, KIND.FLAT);

  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.75, y0 + h, whiteStucco, hex('#d8d2c5'), { topKind: KIND.FLAT, parapet: 0.9 });

  // Long, pale balcony slabs and dark recesses give the OSM curved plan a readable Art Deco rhythm.
  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    const at = (along: number, out: number): [number, number] => [
      edge.p[0] + edge.tan[0] * along + edge.out[0] * out,
      edge.p[1] + edge.tan[1] * along + edge.out[1] * out,
    ];
    for (const flY of [y0 + 4.1, y0 + 7.8]) {
      const slab = at(edge.len / 2, 0.24);
      S.box(slab[0], slab[1], flY - 0.14, flY + 0.1, edge.len + 0.4, 0.48, edge.ang, whiteStucco);
      const rail = at(edge.len / 2, 0.44);
      S.box(rail[0], rail[1], flY + 0.72, flY + 0.82, edge.len + 0.4, 0.06, edge.ang, railDark);
      const band = at(edge.len / 2, 0.04);
      S.box(band[0], band[1], flY + 0.92, flY + 2.2, edge.len * 0.86, 0.08, edge.ang, decoGlass);
    }
    const crown = at(edge.len / 2, 0.16);
    S.box(crown[0], crown[1], y0 + h - 0.25, y0 + h + 0.15, edge.len + 0.2, 0.3, edge.ang, creamBand);
    if (edge.len > 8) {
      const groundBand = at(edge.len / 2, 0.34);
      S.box(groundBand[0], groundBand[1], y0 + 1.15, y0 + 2.9, edge.len * 0.74, 0.08, edge.ang, paleBlue);
    }
    if (edge.len > 6) {
      const lp = at(edge.len / 2, 0.2);
      lights.warm.box(lp[0], lp[1], y0 + 3.8, y0 + 3.95, edge.len * 0.8, 0.04, edge.ang, [1, 1, 1]);
    }
  }

  // Central entrance bow and stepped attic: prominent in riverfront photos, but kept below the low hotel roofline.
  S.box(m.cx, m.cz, y0 + h - 0.2, y0 + 14.2, 12.5, 8.8, m.box.a, whiteStucco, { top: creamBand, topKind: KIND.FLAT });
  S.box(m.cx, m.cz, y0 + 1.0, y0 + 3.1, 4.8, 2.2, m.box.a, decoGlass);
  S.box(m.cx, m.cz, y0 + 0.72, y0 + 1.05, 7.0, 3.4, m.box.a, creamBand);
  S.box(m.cx, m.cz, y0 + 14.2, y0 + 14.75, 14.2, 10.2, m.box.a, creamBand);
  for (const u of [-3.2, 3.2]) {
    const [px, pz] = localPt(m, u, 3.2);
    S.cyl(px, pz, y0 + 0.9, y0 + 3.8, 0.18, 0.18, 8, paleBlue);
  }
  lights.warm.box(m.cx, m.cz, y0 + 3.55, y0 + 3.75, 7.2, 0.12, m.box.a, [1, 1, 1]);
}

function buildSilkPath(S: Buf, lights: LightCollector, m: RingMetrics) {
  // French Château wings with dark slate Mansard roof over the 60-vertex OSM plan
  const limestone = hex('#ede3ce');
  const baseStone = hex('#d2c6b0');
  const mansardSlate = hex('#3d4248');
  const trim = hex('#f7f2e7');
  const y0 = m.floorY;

  drawBasePlinth(S, m, 0.8, baseStone, hex('#dfd7c5'), KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.8, y0 + 14.5, limestone, shade(mansardSlate, 0.85), { topKind: KIND.FLAT });

  // Dark charcoal Mansard roof tier tapering smoothly inward (14.5 -> 19.5 m)
  S.kind = KIND.TILE;
  S.prism(m.ring, y0 + 14.5, y0 + 19.5, mansardSlate, shade(mansardSlate, 0.78), {
    scaleTop: 0.9,
    centre: [m.cx, m.cz],
    topKind: KIND.FLAT,
    parapet: 0.35,
  });

  drawEdgeColonadeDetails(S, m, y0 + 0.8, y0 + 14.5, {
    bayWidth: 5.0,
    pilasterCol: trim,
    shutterCol: hex('#34484d'),
    trimCol: trim,
    floors: 3,
    arcadeH: 4.5,
    floodLight: lights.warm,
  });

  // Dormer gables along straight long edges
  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    if (edge.len < 12) continue;
    const count = Math.max(1, Math.floor(edge.len / 8));
    for (let k = 0; k < count; k++) {
      const along = ((k + 0.5) * edge.len) / count;
      const dp: [number, number] = [
        edge.p[0] + edge.tan[0] * along - edge.out[0] * 1.1,
        edge.p[1] + edge.tan[1] * along - edge.out[1] * 1.1,
      ];
      S.box(dp[0], dp[1], y0 + 14.8, y0 + 17.5, 2.2, 1.4, edge.ang, trim, { top: mansardSlate });
      S.box(dp[0], dp[1], y0 + 15.2, y0 + 16.9, 1.4, 1.48, edge.ang, hex('#2c3940'));
    }
  }
}

function buildTruongTienPlaza(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Curved corner riverfront mall right at Cầu Trường Tiền north approach
  const graniteBase = hex('#5b5e63');
  const champagne = hex('#e4d5b7');
  const glass = hex('#4b6d86');
  const crimson = hex('#b82a34');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + 5.2, graniteBase, champagne, { topKind: KIND.FLAT });
  S.prism(m.ring, y0 + 5.2, y0 + 16.2, glass, hex('#96999e'), { topKind: KIND.FLAT, parapet: 0.7 });

  // Horizontal champagne fascia ribbons + vertical ribs along the curved corner
  for (const edge of m.edges) {
    const at = (along: number, out: number): [number, number] => [
      edge.p[0] + edge.tan[0] * along + edge.out[0] * out,
      edge.p[1] + edge.tan[1] * along + edge.out[1] * out,
    ];
    for (const bandY of [y0 + 5.2, y0 + 9.0, y0 + 12.6, y0 + 16.2]) {
      const bp = at(edge.len / 2, 0.14);
      S.box(bp[0], bp[1], bandY - 0.35, bandY + 0.35, edge.len + 0.15, 0.28, edge.ang, champagne);
    }
    const fins = Math.max(1, Math.round(edge.len / 4.0));
    for (let k = 0; k <= fins; k++) {
      const fp = at((edge.len * k) / fins, 0.1);
      S.box(fp[0], fp[1], y0 + 5.2, y0 + 16.4, 0.28, 0.22, edge.ang, hex('#cdd2d6'));
    }
    if (edge.len > 6) {
      const gp = at(edge.len / 2, 0.22);
      lights.gold.box(gp[0], gp[1], y0 + 16.0, y0 + 16.35, edge.len * 0.9, 0.08, edge.ang, [1, 1, 1]);
      if (edge.out[1] > 0.2) {
        S.box(gp[0], gp[1], y0 + 16.4, y0 + 17.8, Math.min(edge.len * 0.6, 12), 0.22, edge.ang, crimson);
        lights.red.box(gp[0], gp[1], y0 + 16.6, y0 + 17.6, Math.min(edge.len * 0.52, 10), 0.26, edge.ang, [1, 1, 1]);
      }
    }
  }
  // Rooftop skylight drum
  S.prism(shrinkRing(m.ring, 0.55, m.cx, m.cz), y0 + 16.2, y0 + 18.2, champagne, glass, { topKind: KIND.FLAT });
}

function buildPostOffice(S: Buf, lights: LightCollector, m: RingMetrics) {
  const ivory = hex('#f1ede2');
  const trim = hex('#dad4c6');
  const glass = hex('#4a667c');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, m.baseY, y0 + 18.5, ivory, trim, { topKind: KIND.FLAT, parapet: 0.7 });

  drawEdgeColonadeDetails(S, m, y0, y0 + 18.5, {
    bayWidth: 4.5,
    pilasterCol: hex('#f7f4ec'),
    shutterCol: glass,
    trimCol: hex('#e5dfd0'),
    floors: 4,
    arcadeH: 4.5,
    floodLight: lights.warm,
  });

  // Corner clock/telecom tower shaft + spire up to 28.5 m
  const [tx, tz] = localPt(m, -m.box.w * 0.24, -m.box.d * 0.16);
  S.kind = KIND.PLAIN;
  S.box(tx, tz, y0 + 18.5, y0 + 25.5, 9.5, 8.5, m.box.a, ivory, { top: trim, topKind: KIND.FLAT });
  S.box(tx, tz, y0 + 22.8, y0 + 24.4, 9.7, 8.7, m.box.a, hex('#2f4c73'));
  lights.cool.box(tx, tz, y0 + 23.0, y0 + 24.2, 9.8, 8.8, m.box.a, [1, 1, 1]);
  S.cyl(tx, tz, y0 + 25.5, y0 + 28.6, 0.16, 0.05, 6, hex('#ced3d8'));
}

function buildLearningCenter(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Trung tâm Học liệu ĐH Huế: warm sandstone volume + curved/angled blue glass reading atrium + white brise-soleil
  const sandstone = hex('#dfd1b8');
  const whiteRib = hex('#f3efe6');
  const glass = hex('#496a84');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.MODERN;
  S.prism(m.ring, m.baseY, y0 + 21.2, sandstone, hex('#b9b4aa'), { topKind: KIND.FLAT });

  // Overhanging sculptural roof slab
  S.kind = KIND.PLAIN;
  S.prism(offsetRing(m.ring, 0.35), y0 + 21.2, y0 + 23.8, whiteRib, hex('#c8c3b8'), { topKind: KIND.FLAT, parapet: 0.4 });

  for (const edge of m.edges) {
    const at = (along: number, out: number): [number, number] => [
      edge.p[0] + edge.tan[0] * along + edge.out[0] * out,
      edge.p[1] + edge.tan[1] * along + edge.out[1] * out,
    ];
    // Glazed reading curtain bay + horizontal brise-soleil louvers
    const gp = at(edge.len / 2, 0.06);
    S.box(gp[0], gp[1], y0 + 4.2, y0 + 20.5, edge.len * 0.78, 0.1, edge.ang, glass);
    for (let ly = y0 + 5.6; ly < y0 + 20.4; ly += 2.2) {
      const lp = at(edge.len / 2, 0.18);
      S.box(lp[0], lp[1], ly, ly + 0.18, edge.len * 0.82, 0.34, edge.ang, whiteRib);
    }
    const fp = at(edge.len / 2, 0.22);
    lights.warm.box(fp[0], fp[1], y0 + 20.8, y0 + 21.1, edge.len * 0.75, 0.06, edge.ang, [1, 1, 1]);
  }
}

function buildCityHall(S: Buf, lights: LightCollector, m: RingMetrics, group: THREE.Group) {
  // UBND TP Huế (70 Lê Lợi): faces NW (-v) onto Đường Lê Lợi with monumental gate, forecourt, pediment & 5 wing roofs
  const cream = hex('#efe0b4');
  const trim = hex('#f6f1e4');
  const stoneTop = hex('#d6cfc0');
  const roofCol = hex('#8c4332');
  const green = hex('#2f4a3c');
  const glass = hex('#4b6d82');
  const gold = hex('#e4bf56');
  const granite = hex('#aba393');
  const crimson = hex('#b72c2a');
  const y0 = m.floorY;

  drawBasePlinth(S, m, 0.85, hex('#c4b9a4'), hex('#dad2c0'), KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.85, y0 + 11.4, cream, stoneTop, { topKind: KIND.FLAT, parapet: 0.55 });

  drawEdgeColonadeDetails(S, m, y0 + 0.85, y0 + 11.4, {
    bayWidth: 4.5,
    pilasterCol: trim,
    shutterCol: green,
    trimCol: trim,
    floors: 3,
    arcadeH: 3.6,
    floodLight: lights.warm,
  });

  // Symmetrical stone stairs, portico, 2nd-floor balcony & classical triangular pediment facing NW (-v) onto Lê Lợi
  const centerU = -0.8;
  const frontV = -m.box.d * 0.5;
  const frontNormal = [-m.vx, 0, -m.vz];
  S.base = m.floorRise;
  S.kind = KIND.PLAIN;

  // Landing & 3-step entrance stairs projecting cleanly toward -v
  localBox(S, m, centerU, frontV - 1.5, y0 + 0.72, y0 + 1.45, 21.0, 3.6, granite);
  for (let step = 0; step < 3; step++) {
    localBox(S, m, centerU, frontV - 2.6 - step * 0.9, y0 + 0.85 + (2 - step) * 0.2, y0 + 1.08 + (2 - step) * 0.2,
      19.2 + step * 1.4, 1.05, trim);
  }

  // Portico columns & glazed civic lobby recess
  localBox(S, m, centerU, frontV - 0.35, y0 + 1.45, y0 + 6.2, 16.5, 0.9, cream);
  localBox(S, m, centerU, frontV - 0.82, y0 + 1.8, y0 + 5.7, 10.8, 0.16, glass);
  for (const cu of [-7.2, -3.2, 1.6, 5.6]) {
    const [px, pz] = localPt(m, cu, frontV - 2.4);
    S.cyl(px, pz, y0 + 1.45, y0 + 6.25, 0.52, 0.48, 12, trim);
  }
  const [canopyX, canopyZ] = localPt(m, centerU, frontV - 1.55);
  S.kind = KIND.TILE;
  S.hip(canopyX, canopyZ, 17.6, 3.8, m.box.a, y0 + 6.25, 1.75, roofCol, {
    flare: 0.08, over: 0.55, fascia: 0.18, fasciaCol: gold, ridgeCol: gold, hips: true,
  });

  // Central 2nd-floor balcony & balustrade facing -v
  S.kind = KIND.PLAIN;
  localBox(S, m, centerU, frontV - 1.05, y0 + 6.35, y0 + 7.05, 13.8, 2.1, trim);
  for (let bu = -6.2; bu <= 4.8; bu += 1.8) {
    localBox(S, m, bu, frontV - 1.98, y0 + 7.05, y0 + 7.78, 0.14, 0.14, trim);
  }
  localBox(S, m, centerU, frontV - 1.98, y0 + 7.72, y0 + 7.84, 13.8, 0.16, trim);

  // Triangular pediment over central Lê Lợi facade
  const gableFrontV = frontV - 0.15;
  const gableHalfW = 10.6;
  const gableBaseY = y0 + 11.4;
  const gablePeakY = y0 + 15.8;
  const gablePoint = (u: number, y: number, vShift = 0): [number, number, number] => {
    const [x, z] = localPt(m, centerU + u, gableFrontV + vShift);
    return [x, y, z];
  };
  const fL = gablePoint(-gableHalfW, gableBaseY);
  const fR = gablePoint(gableHalfW, gableBaseY);
  const fP = gablePoint(0, gablePeakY);
  const bL = gablePoint(-gableHalfW, gableBaseY, 0.72);
  const bR = gablePoint(gableHalfW, gableBaseY, 0.72);
  const bP = gablePoint(0, gablePeakY, 0.72);

  S.tri(fR, fP, fL, trim, frontNormal);
  S.tri(bL, bP, bR, cream, [m.vx, 0, m.vz]);
  S.quad(fR, fL, bL, bR, trim, [0, -1, 0]);
  S.quad(fL, fP, bP, bL, trim, frontNormal);
  S.quad(fP, fR, bR, bP, trim, frontNormal);

  const pL = gablePoint(-gableHalfW * 0.74, gableBaseY + 0.5, -0.05);
  const pR = gablePoint(gableHalfW * 0.74, gableBaseY + 0.5, -0.05);
  const pP = gablePoint(0, gablePeakY - 0.55, -0.05);
  S.tri(pR, pP, pL, cream, frontNormal);

  // Red-and-gold National Emblem & star in pediment facing Lê Lợi (-v)
  const crestY = gableBaseY + 2.3;
  localBox(S, m, centerU, gableFrontV - 0.14, crestY - 0.58, crestY + 0.58, 2.0, 0.14, gold);
  localBox(S, m, centerU, gableFrontV - 0.18, crestY - 0.42, crestY + 0.42, 1.5, 0.18, crimson);
  const starCenter = gablePoint(0, crestY, -0.29);
  const starPoints = Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? 0.32 : 0.14;
    return gablePoint(Math.cos(angle) * radius, crestY + Math.sin(angle) * radius, -0.29);
  });
  for (let i = 0; i < starPoints.length; i++) {
    S.tri(starCenter, starPoints[(i + 1) % starPoints.length], starPoints[i], gold, frontNormal);
  }
  lights.gold.box(...localPt(m, centerU, gableFrontV - 0.22), gableBaseY - 0.2, gableBaseY + 0.15, 20.0, 0.08, m.box.a, [1, 1, 1]);

  // 5 wing-fitted terracotta hipped roofs verified inside m.ring
  S.joined(() => {
    S.kind = KIND.TILE;
    const wings: [number, number, number, number, number][] = [
      [-0.9, 0.0, 21.8, 30.2, 3.8],
      [-26.5, -2.0, 24.6, 13.0, 3.0],
      [26.0, -1.6, 24.6, 13.0, 3.0],
      [-45.4, -1.7, 11.0, 16.4, 3.1],
      [45.0, -1.3, 11.6, 16.4, 3.1],
    ];
    for (const [wu, wv, ww, wd, rh] of wings) {
      const [px, pz] = localPt(m, wu, wv);
      if (!boxInsideRing(px, pz, ww, wd, m.box.a, m.ring, 0.08)) continue;
      S.hip(px, pz, ww, wd, m.box.a, y0 + 11.4, rh, roofCol, {
        flare: 0.22,
        over: 0.15,
        fascia: 0.22,
        fasciaCol: trim,
        ridgeCol: trim,
        hips: true,
      });
    }
  });

  // Forecourt ceremonial plaza paving (< 0.14m above ground so roads/overlap stay clean) + national flags
  S.kind = KIND.PLAIN;
  const plazaY0 = groundHeightAt(m.cx, m.cz);
  localBox(S, m, centerU, -36.5, plazaY0 - 0.1, plazaY0 + 0.09, 24.0, 29.0, hex('#d7cfc0'));
  for (const fu of [-16, -8.5, -1, 6.5, 14]) {
    const [fx, fz] = localPt(m, fu, -25.5);
    const fy = groundHeightAt(fx, fz);
    S.cyl(fx, fz, fy, fy + 7.4, 0.06, 0.035, 8, hex('#e4e8ec'));
    const [flagX, flagZ] = localPt(m, fu + 0.9, -25.5);
    S.box(flagX, flagZ, fy + 6.0, fy + 7.15, 1.8, 0.06, m.box.a, hex('#d42428'));
  }

  // Monumental Cổng UBND TP Huế & perimeter fence along Lê Lợi (v = -52.0m, 4.5m inside asphalt edge)
  const fenceV = -52.0;
  const fenceBaseCol = hex('#dfd6c2');
  const fenceIron = hex('#3b4642');
  const portalCream = hex('#f4ecd8');
  const portalOchre = hex('#e3cb8e');

  // Grand triple-portal main gate centered at u = -0.8, v = -52.0
  for (const pu of [-10.8, -6.2, 4.6, 9.2]) {
    const [px, pz] = localPt(m, pu, fenceV);
    const py = groundHeightAt(px, pz);
    const isMain = Math.abs(pu + 0.8) < 7.0;
    const pw = isMain ? 1.2 : 0.9;
    const ph = isMain ? 4.9 : 3.8;
    S.box(px, pz, py - 0.1, py + ph, pw, pw, m.box.a, portalOchre);
    S.box(px, pz, py + ph, py + ph + 0.35, pw + 0.25, pw + 0.25, m.box.a, portalCream);
    S.cyl(px, pz, py + ph + 0.35, py + ph + 0.85, 0.24, 0.08, 8, gold);
  }
  const [gCx, gCz] = localPt(m, centerU, fenceV);
  const gCy = groundHeightAt(gCx, gCz);
  S.box(gCx, gCz, gCy + 3.65, gCy + 4.55, 20.6, 0.72, m.box.a, portalCream);
  S.box(gCx, gCz, gCy + 4.55, gCy + 5.7, 11.4, 0.65, m.box.a, crimson);
  S.kind = KIND.TILE;
  S.hip(gCx, gCz, 12.2, 2.1, m.box.a, gCy + 5.7, 1.25, roofCol, {
    flare: 0.14, over: 0.3, fascia: 0.16, fasciaCol: gold, ridgeCol: gold, hips: true,
  });
  S.kind = KIND.PLAIN;
  lights.gold.box(gCx, gCz, gCy + 4.35, gCy + 4.55, 19.6, 0.82, m.box.a, [1, 1, 1]);

  // Crisp sign texture facing NW onto Lê Lợi
  const [signX, signZ] = localPt(m, centerU, fenceV - 0.38);
  const ubndTex = makeSignCanvasTexture(
    '#9e2220',
    '#d9b44a',
    '#fff4d2',
    ['ỦY BAN NHÂN DÂN THÀNH PHỐ HUẾ', '70 LÊ LỢI • THỪA THIÊN HUẾ'],
    '#ffd86b',
  );
  addOrientedSignPlane(group, signX, gCy + 5.12, signZ, -m.vx, -m.vz, 9.8, 1.05, ubndTex);

  // Twin neat guardhouses inside the entrance wings
  for (const gu of [-13.4, 11.8]) {
    const [gx, gz] = localPt(m, gu, fenceV + 2.4);
    const gy = groundHeightAt(gx, gz);
    S.box(gx, gz, gy - 0.1, gy + 2.75, 2.3, 2.1, m.box.a, portalCream, { top: roofCol, topKind: KIND.TILE });
    S.box(gx, gz, gy + 1.0, gy + 2.1, 1.6, 2.18, m.box.a, glass);
  }

  // Left & right ivory plinth + iron railing fence along Lê Lợi frontage
  const segs: [number, number][] = [
    [-57.0, -11.4],
    [9.8, 54.0],
  ];
  for (const [u0, u1] of segs) {
    const midU = (u0 + u1) * 0.5;
    const len = u1 - u0;
    const [fx, fz] = localPt(m, midU, fenceV);
    const fy = groundHeightAt(fx, fz);
    S.box(fx, fz, fy - 0.1, fy + 0.72, len, 0.42, m.box.a, fenceBaseCol);
    S.box(fx, fz, fy + 0.72, fy + 0.88, len, 0.52, m.box.a, portalCream);
    S.box(fx, fz, fy + 1.95, fy + 2.08, len, 0.12, m.box.a, fenceIron);
    S.box(fx, fz, fy + 1.15, fy + 1.26, len, 0.1, m.box.a, fenceIron);
    for (let u = u0 + 1.4; u <= u1 - 1.0; u += 2.2) {
      const [bx, bz] = localPt(m, u, fenceV);
      S.box(bx, bz, fy + 0.88, fy + 2.08, 0.09, 0.09, m.box.a, fenceIron);
    }
    const piers = Math.max(2, Math.round(len / 9.0));
    for (let k = 0; k <= piers; k++) {
      const pu = u0 + (len * k) / piers;
      const [px, pz] = localPt(m, pu, fenceV);
      const py = groundHeightAt(px, pz);
      S.box(px, pz, fy - 0.1, py + 2.45, 0.68, 0.68, m.box.a, portalOchre);
      S.box(px, pz, py + 2.45, py + 2.65, 0.84, 0.84, m.box.a, portalCream);
      lights.warm.box(px, pz, py + 2.65, py + 2.95, 0.34, 0.34, m.box.a, [1, 1, 1]);
    }
  }
}

function buildCulturalHall(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Nhà Văn hóa Huế: modernist portico, concrete fins, pitched civic hall roof
  const ochre = hex('#dfd1b2');
  const whiteFin = hex('#f2eee4');
  const roofCol = hex('#7c4333');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.CIVIC;
  S.prism(m.ring, m.baseY, y0 + 12.8, ochre, shade(roofCol, 0.85), { topKind: KIND.TILE });

  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    if (edge.len < 6) continue;
    const fins = Math.max(2, Math.round(edge.len / 2.8));
    for (let k = 0; k <= fins; k++) {
      const along = (edge.len * k) / fins;
      const fp: [number, number] = [
        edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.16,
        edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.16,
      ];
      S.box(fp[0], fp[1], y0 + 3.8, y0 + 12.8, 0.24, 0.34, edge.ang, whiteFin);
    }
    const gp: [number, number] = [edge.mid[0] + edge.out[0] * 0.2, edge.mid[1] + edge.out[1] * 0.2];
    lights.gold.box(gp[0], gp[1], y0 + 12.3, y0 + 12.7, edge.len * 0.8, 0.06, edge.ang, [1, 1, 1]);
  }
  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(m.cx, m.cz, Math.min(38, m.box.w * 0.82), Math.min(26, m.box.d * 0.8), m.box.a, y0 + 12.8, 3.7, roofCol, {
      flare: 0.2,
      over: 0.8,
      fascia: 0.25,
      fasciaCol: whiteFin,
      ridgeCol: hex('#dfd4bc'),
      hips: true,
    });
  });
}

function buildMuongThanh(S: Buf, lights: LightCollector, m: RingMetrics) {
  const sandstone = hex('#d5bc96');
  const walnut = hex('#5e4637');
  const ivory = hex('#eee6d6');
  const glass = hex('#4a667b');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + 6.0, walnut, sandstone, { topKind: KIND.FLAT });
  S.prism(shrinkRing(m.ring, 0.95, m.cx, m.cz), y0 + 6.0, y0 + 24.4, sandstone, ivory, { topKind: KIND.FLAT });

  // Recessed balcony grid + dark glass along outer facades
  for (const edge of m.edges) {
    if (edge.len < 6) continue;
    const bays = Math.max(2, Math.round(edge.len / 4.2));
    const bw = edge.len / bays;
    for (let fl = 0, y = y0 + 6.4; y < y0 + 23.8; fl++, y += 3.0) {
      const sp: [number, number] = [edge.mid[0] + edge.out[0] * 0.08, edge.mid[1] + edge.out[1] * 0.08];
      S.box(sp[0], sp[1], y - 0.14, y + 0.1, edge.len * 0.94, 0.22, edge.ang, ivory);
      for (let k = 0; k < bays; k++) {
        const along = (k + 0.5) * bw;
        const wp: [number, number] = [
          edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.04,
          edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.04,
        ];
        S.box(wp[0], wp[1], y + 0.15, y + 2.35, bw * 0.68, 0.08, edge.ang, glass);
        if ((fl + k) % 3 === 0) {
          lights.warm.box(wp[0], wp[1], y + 0.25, y + 2.1, bw * 0.56, 0.1, edge.ang, [1, 1, 1]);
        }
      }
    }
  }
  // Sky lounge crown + chamfered royal roof
  S.box(m.cx, m.cz, y0 + 24.4, y0 + 26.2, m.box.w * 0.72, m.box.d * 0.72, m.box.a, glass);
  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(m.cx, m.cz, m.box.w * 0.76, m.box.d * 0.76, m.box.a, y0 + 26.2, 2.3, hex('#7a4132'), {
      flare: 0.3,
      over: 0.75,
      fascia: 0.22,
      fasciaCol: hex('#e2c16b'),
      hips: true,
    });
  });
  lights.gold.box(m.cx, m.cz, y0 + 24.2, y0 + 24.6, m.box.w * 0.78, m.box.d * 0.78, m.box.a, [1, 1, 1]);
}

function buildCenturyRiverside(S: Buf, lights: LightCollector, m: RingMetrics) {
  // L-shaped riverfront resort hotel (23.5 m) with horizontal continuous balconies & terracotta roof
  const ivory = hex('#efeae0');
  const trim = hex('#f7f4ed');
  const glass = hex('#48687e');
  const roofCol = hex('#944b36');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.MODERN;
  S.prism(m.ring, m.baseY, y0 + 20.0, ivory, hex('#d4d0c7'), { topKind: KIND.FLAT, parapet: 0.65 });

  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    if (edge.len < 6) continue;
    for (let y = y0 + 3.8; y < y0 + 19.5; y += 3.2) {
      const bp: [number, number] = [edge.mid[0] + edge.out[0] * 0.04, edge.mid[1] + edge.out[1] * 0.04];
      S.box(bp[0], bp[1], y - 0.12, y + 0.12, edge.len, 0.24, edge.ang, trim);
      const wp: [number, number] = [edge.mid[0] + edge.out[0] * 0.02, edge.mid[1] + edge.out[1] * 0.02];
      S.box(wp[0], wp[1], y + 0.8, y + 2.6, edge.len * 0.84, 0.06, edge.ang, glass);
    }
    const lp: [number, number] = [edge.mid[0] + edge.out[0] * 0.06, edge.mid[1] + edge.out[1] * 0.06];
    lights.warm.box(lp[0], lp[1], y0 + 19.5, y0 + 19.9, edge.len * 0.85, 0.05, edge.ang, [1, 1, 1]);
  }

  placeSafeWingHips(S, m, y0 + 20.0, 3.4, roofCol, trim, 0.35);
}

interface PlacedHipBox {
  cx: number;
  cz: number;
  w: number;
  d: number;
  ang: number;
}

function hipsOverlap2D(a: PlacedHipBox, b: PlacedHipBox): boolean {
  const radSum = (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) * 0.5;
  if (Math.hypot(a.cx - b.cx, a.cz - b.cz) > radSum) return false;
  const checkPointsIn = (src: PlacedHipBox, dst: PlacedHipBox): boolean => {
    const ux = Math.cos(src.ang), uz = Math.sin(src.ang);
    const vx = -uz, vz = ux;
    const dx = Math.cos(dst.ang), dz = Math.sin(dst.ang);
    const dux = dx, duz = dz, dvx = -dz, dvz = dx;
    const hw = dst.w * 0.5 + 0.15, hd = dst.d * 0.5 + 0.15;
    for (const su of [-0.48, 0, 0.48]) {
      for (const sv of [-0.48, 0, 0.48]) {
        const px = src.cx + ux * (su * src.w) + vx * (sv * src.d) - dst.cx;
        const pz = src.cz + uz * (su * src.w) + vz * (sv * src.d) - dst.cz;
        if (Math.abs(px * dux + pz * duz) < hw && Math.abs(px * dvx + pz * dvz) < hd) return true;
      }
    }
    return false;
  };
  return checkPointsIn(a, b) || checkPointsIn(b, a);
}

/**
 * Places hipped terracotta roofs strictly inside `m.ring`:
 * - On nearly-rectangular plans (`rectness >= 0.78`), places a single OBB hip if verified inside `m.ring`.
 * - On concave L/U/C plans, places pitched wing hips along major edges pushed inward and verified by `boxInsideRing`
 *   plus 2D OBB non-overlap so roofs never collide or bridge across inner courtyards.
 */
function placeSafeWingHips(
  S: Buf,
  m: RingMetrics,
  eaveY: number,
  roofH: number,
  roofCol: number[],
  fasciaCol: number[],
  over = 0.45,
) {
  const rectness = m.area / Math.max(1, m.box.w * m.box.d);
  S.joined(() => {
    S.kind = KIND.TILE;
    if (
      rectness >= 0.78 &&
      boxInsideRing(m.cx, m.cz, m.box.w * 0.86 + over * 2, m.box.d * 0.86 + over * 2, m.box.a, m.ring, 0.25)
    ) {
      S.hip(m.cx, m.cz, m.box.w * 0.86, m.box.d * 0.86, m.box.a, eaveY, roofH, roofCol, {
        flare: 0.22,
        over,
        fascia: 0.24,
        fasciaCol,
        ridgeCol: hex('#e4cb86'),
        hips: true,
      });
      return;
    }

    const placed: PlacedHipBox[] = [];
    const sorted = [...m.edges].filter((e) => e.len >= 10).sort((a, b) => b.len - a.len);
    for (const edge of sorted) {
      let edgePlaced = false;
      for (const wingD of [12.5, 10.5, 8.5, 6.5]) {
        for (const lenFrac of [0.82, 0.66, 0.5]) {
          const wingL = Math.min(edge.len * lenFrac, 42);
          if (wingL < 6.5) continue;
          const px = edge.mid[0] - edge.out[0] * (wingD * 0.5 + 1.1);
          const pz = edge.mid[1] - edge.out[1] * (wingD * 0.5 + 1.1);
          const cand: PlacedHipBox = { cx: px, cz: pz, w: wingL + over * 2, d: wingD + over * 2, ang: edge.ang };
          if (placed.some((q) => hipsOverlap2D(cand, q))) continue;
          if (boxInsideRing(px, pz, wingL + over * 2, wingD + over * 2, edge.ang, m.ring, 0.3)) {
            placed.push(cand);
            S.hip(px, pz, wingL, wingD, edge.ang, eaveY, Math.min(roofH, wingD * 0.32), roofCol, {
              flare: 0.18,
              over,
              fascia: 0.22,
              fasciaCol,
              ridgeCol: hex('#e4cb86'),
              hips: true,
            });
            edgePlaced = true;
            break;
          }
        }
        if (edgePlaced) break;
      }
    }
  });
}

function buildHuongGiang(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Hương Giang Hotel Resort & Spa: Ngô Viết Thụ modernist crisp horizontal concrete balconies & warm wood accents
  const white = hex('#f2efe6');
  const woodAccent = hex('#8b5c3c');
  const glass = hex('#4a697e');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.MODERN;
  S.prism(m.ring, m.baseY, y0 + 22.0, white, hex('#9b958a'), { topKind: KIND.FLAT });

  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    if (edge.len < 6) continue;
    for (let y = y0 + 4.0; y < y0 + 21.5; y += 3.5) {
      const bp: [number, number] = [edge.mid[0] + edge.out[0] * 0.25, edge.mid[1] + edge.out[1] * 0.25];
      S.box(bp[0], bp[1], y - 0.14, y + 0.12, edge.len + 0.2, 0.5, edge.ang, white);
      S.box(edge.mid[0] + edge.out[0] * 0.05, edge.mid[1] + edge.out[1] * 0.05, y + 0.7, y + 2.7, edge.len * 0.85, 0.08, edge.ang, glass);
    }
    const fp: [number, number] = [edge.mid[0] + edge.out[0] * 0.15, edge.mid[1] + edge.out[1] * 0.15];
    S.box(fp[0], fp[1], y0 + 21.8, y0 + 22.6, edge.len + 0.4, 0.45, edge.ang, woodAccent);
    lights.warm.box(fp[0], fp[1], y0 + 21.5, y0 + 21.8, edge.len * 0.8, 0.08, edge.ang, [1, 1, 1]);
  }
  S.box(m.cx, m.cz, y0 + 22.0, y0 + 25.0, m.box.w * 0.58, m.box.d * 0.58, m.box.a, white, { top: hex('#7b4c39'), topKind: KIND.TILE });
}

function buildSenna(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Senna Hue Hotel: Indochine ochre-ivory colonial hotel with arched portico & dark tiled pavilion roofs
  const ochre = hex('#ebd8ad');
  const trim = hex('#f6f0e2');
  const shutter = hex('#2c4d3e');
  const roofCol = hex('#6b4135');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, m.baseY, y0 + 18.8, ochre, shade(roofCol, 0.85), { topKind: KIND.TILE });

  drawEdgeColonadeDetails(S, m, y0, y0 + 18.8, {
    bayWidth: 4.8,
    pilasterCol: trim,
    shutterCol: shutter,
    trimCol: trim,
    floors: 5,
    arcadeH: 4.0,
    balconyCols: hex('#3b3632'),
    floodLight: lights.warm,
  });

  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(m.cx, m.cz, m.box.w * 0.94, m.box.d * 0.94, m.box.a, y0 + 18.8, 4.2, roofCol, {
      flare: 0.25,
      over: 0.85,
      fascia: 0.25,
      fasciaCol: trim,
      ridgeCol: hex('#e2c77d'),
      hips: true,
    });
  });
}

function buildHospitalModern(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  const white = hex('#F4F6F9');
  const silver = hex('#CFD6DF');
  const roofDeck = hex('#CBD2DA');
  const glass = hex('#346888');
  const medCross = hex('#D6342C');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + h - 2.0, white, roofDeck, { topKind: KIND.FLAT, parapet: 0.75 });

  for (const edge of m.edges) {
    if (edge.len < 4.5) continue;
    const bays = Math.max(2, Math.round(edge.len / 4.2));
    const bayWidth = edge.len / bays;
    for (let y = y0 + 3.1; y < y0 + h - 2.6; y += 3.25) {
      for (let bay = 0; bay < bays; bay++) {
        const along = (bay + 0.5) * bayWidth;
        const p: [number, number] = [
          edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.08,
          edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.08,
        ];
        S.box(p[0], p[1], y + 0.45, y + 2.25, bayWidth * 0.72, 0.12, edge.ang, glass);
      }
      const sill: [number, number] = [edge.mid[0] + edge.out[0] * 0.11, edge.mid[1] + edge.out[1] * 0.11];
      S.box(sill[0], sill[1], y + 2.42, y + 2.62, edge.len * 0.94, 0.16, edge.ang, silver);
    }
    for (let bay = 0; bay <= bays; bay++) {
      const along = bay * bayWidth;
      const p: [number, number] = [
        edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.11,
        edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.11,
      ];
      S.box(p[0], p[1], y0 + 3.0, y0 + h - 2.4, 0.14, 0.16, edge.ang, white);
    }
    if (edge.len >= 16 && (variant === 1 || variant === 2 || variant === 3)) {
      const rp: [number, number] = [edge.mid[0] + edge.out[0] * 0.16, edge.mid[1] + edge.out[1] * 0.16];
      lights.cool.box(rp[0], rp[1], y0 + h - 2.8, y0 + h - 2.45, edge.len * 0.68, 0.06, edge.ang, [1, 1, 1]);
    }
  }

  if (m.area > 180) {
    const pentRing = shrinkRing(m.ring, 0.36, m.cx, m.cz);
    S.prism(pentRing, y0 + h - 2.0, y0 + h - 0.15, silver, hex('#9aa2ac'), { topKind: KIND.FLAT });
    for (const [du, dv, w, d] of [[-3.4, -1.5, 3.0, 2.2], [3.6, 1.2, 2.6, 2.0]]) {
      const [ux, uz] = localPt(m, du, dv);
      if (boxInsideRing(ux, uz, w, d, m.box.a, pentRing, 0.2)) {
        S.box(ux, uz, y0 + h - 0.15, y0 + h + 0.75, w, d, m.box.a, hex('#aeb6c0'));
      }
    }
  }

  if (variant === 1 || variant === 2 || variant === 4) {
    const front = m.edges.filter((edge) => edge.out[1] < -0.25 || edge.out[0] < -0.25 || edge.out[1] > 0.45)
      .sort((a, b) => b.len - a.len)[0];
    if (front) {
      const signX = front.mid[0] + front.out[0] * 0.2;
      const signZ = front.mid[1] + front.out[1] * 0.2;
      const signWidth = Math.min(front.len * 0.56, 22);
      S.box(signX, signZ, y0 + h - 4.4, y0 + h - 3.9, signWidth, 0.16, front.ang, glass);
      // Red Cross medical emblem on main wing crown
      S.box(signX, signZ, y0 + h - 3.6, y0 + h - 2.2, 0.48, 0.2, front.ang, medCross);
      S.box(signX, signZ, y0 + h - 3.15, y0 + h - 2.65, 1.45, 0.2, front.ang, medCross);

      if (variant === 1) {
        const canopyWidth = Math.min(front.len * 0.52, 20);
        const canopyX = front.mid[0] + front.out[0] * 1.5;
        const canopyZ = front.mid[1] + front.out[1] * 1.5;
        S.box(canopyX, canopyZ, y0 + 3.55, y0 + 3.95, canopyWidth, 2.6, front.ang, silver);
        for (const offset of [-canopyWidth * 0.4, 0, canopyWidth * 0.4]) {
          const x = canopyX + front.tan[0] * offset;
          const z = canopyZ + front.tan[1] * offset;
          S.box(x, z, y0 + 0.2, y0 + 3.55, 0.28, 0.28, front.ang, silver);
        }
      }
    }
  }
}

function buildHospitalColonial(S: Buf, lights: LightCollector, m: RingMetrics, h: number) {
  // Historic BVTW Pháp thuộc pavilion: light architectural flat terrace deck underneath cleanly fitted terracotta wing hips
  const wall = hex('#f0eadc');
  const trim = hex('#f7f4ec');
  const terraceTop = hex('#d2d6da');
  const roofCol = hex('#9a4a36');
  const y0 = m.floorY;

  drawBasePlinth(S, m, 0.75, hex('#cfc4ae'), hex('#dfd7c5'), KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;

  const eaveH = h - 2.5;
  S.prism(m.ring, y0 + 0.75, y0 + eaveH, wall, terraceTop, { topKind: KIND.FLAT, parapet: 0.48 });

  // Place crisp terracotta pitched roofs strictly on the historic perimeter wings (never a giant flat red slab!)
  if (m.box.w > 90 && m.box.d > 90) {
    S.joined(() => {
      S.kind = KIND.TILE;
      const wingRects: [number, number, number, number, number][] = [
        [-29.5, -57.2, 61.0, 12.2, 2.8],
        [-52.5, -10.2, 12.2, 73.0, 2.8],
        [26.5, 58.2, 71.0, 11.4, 2.6],
        [5.0, 4.0, 22.0, 12.4, 2.5],
        [-18.2, 35.0, 10.2, 28.0, 2.4],
      ];
      for (const [wu, wv, ww, wd, rh] of wingRects) {
        const [px, pz] = localPt(m, wu, wv);
        if (boxInsideRing(px, pz, ww, wd, m.box.a, m.ring, 0.1)) {
          S.hip(px, pz, ww, wd, m.box.a, y0 + eaveH, rh, roofCol, {
            flare: 0.18,
            over: 0.25,
            fascia: 0.22,
            fasciaCol: trim,
            ridgeCol: hex('#e4cb86'),
            hips: true,
          });
        }
      }
    });
    // Skylight / ventilation monitors on the flat concrete surgical/ward terraces
    S.kind = KIND.PLAIN;
    for (const [su, sv, sw, sd] of [[-8, -22, 14, 7], [22, 18, 12, 8]]) {
      const [sx, sz] = localPt(m, su, sv);
      if (boxInsideRing(sx, sz, sw + 1, sd + 1, m.box.a, m.ring, 0.2)) {
        S.box(sx, sz, y0 + eaveH, y0 + eaveH + 0.9, sw, sd, m.box.a, trim, { top: hex('#9cb3c4'), topKind: KIND.FLAT });
      }
    }
  } else {
    placeSafeWingHips(S, m, y0 + eaveH, 2.5, roofCol, trim, 0.3);
  }

  drawEdgeColonadeDetails(S, m, y0 + 0.75, y0 + eaveH, {
    bayWidth: 4.5,
    pilasterCol: trim,
    shutterCol: hex('#2e4b3e'),
    trimCol: trim,
    floors: Math.max(2, Math.round((h - 3) / 3.6)),
    arcadeH: 3.6,
    floodLight: lights.warm,
  });
}

function buildSongPlatform(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Sống Platform: sculpted contemporary sandstone & bronze-ribbed mall with glazed atrium & vertical fins
  const stone = hex('#e2d6c2');
  const bronze = hex('#7a5b3e');
  const glass = hex('#486880');
  const y0 = m.floorY;
  const h = 30.5;

  S.base = m.floorRise;
  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + 5.8, bronze, stone, { topKind: KIND.FLAT });
  S.prism(m.ring, y0 + 5.8, y0 + h - 2.5, stone, hex('#8f9499'), { topKind: KIND.FLAT, parapet: 0.8 });

  for (const edge of m.edges) {
    if (edge.len < 6) continue;
    const gp: [number, number] = [edge.mid[0] + edge.out[0] * 0.08, edge.mid[1] + edge.out[1] * 0.08];
    S.box(gp[0], gp[1], y0 + 6.5, y0 + h - 4.5, edge.len * 0.78, 0.1, edge.ang, glass);
    const fins = Math.max(3, Math.round(edge.len / 2.2));
    for (let k = 0; k <= fins; k++) {
      const along = (edge.len * k) / fins;
      const fp: [number, number] = [
        edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.2,
        edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.2,
      ];
      S.box(fp[0], fp[1], y0 + 5.8, y0 + h - 2.6, 0.22, 0.36, edge.ang, bronze);
    }
    lights.gold.box(gp[0], gp[1], y0 + h - 3.2, y0 + h - 2.7, edge.len * 0.82, 0.14, edge.ang, [1, 1, 1]);
  }
  S.prism(shrinkRing(m.ring, 0.58, m.cx, m.cz), y0 + h - 2.5, y0 + h, bronze, hex('#6a6e72'), { topKind: KIND.FLAT });
}

function buildCivicColonialComplex(
  S: Buf,
  lights: LightCollector,
  m: RingMetrics,
  wallCol: number[],
  roofCol: number[],
  eaveH: number,
  ridgeH: number,
  floors: number,
) {
  const trim = hex('#f6f1e4');
  const y0 = m.floorY;
  const rectness = m.area / Math.max(1, m.box.w * m.box.d);
  const flatTop = rectness < 0.78 ? hex('#d2cec4') : shade(roofCol, 0.85);

  drawBasePlinth(S, m, 0.75, hex('#c4b9a4'), hex('#dfd8c6'), KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.75, y0 + eaveH, wallCol, flatTop, { topKind: rectness < 0.78 ? KIND.FLAT : KIND.TILE, parapet: 0.55 });

  drawEdgeColonadeDetails(S, m, y0 + 0.75, y0 + eaveH, {
    bayWidth: 4.5,
    pilasterCol: trim,
    shutterCol: hex('#2d493c'),
    trimCol: trim,
    floors,
    arcadeH: 3.6,
    floodLight: lights.warm,
  });

  placeSafeWingHips(S, m, y0 + eaveH, ridgeH - eaveH, roofCol, trim, 0.35);
}

function buildCityLibrary(S: Buf, lights: LightCollector, m: RingMetrics) {
  const stone = hex('#e4d5bb');
  const terraFin = hex('#a45a44');
  const glass = hex('#4b6d85');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.MODERN;
  S.prism(m.ring, m.baseY, y0 + 20.5, stone, hex('#a8a39b'), { topKind: KIND.FLAT, parapet: 0.8 });

  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    if (edge.len < 6) continue;
    const gp: [number, number] = [edge.mid[0] + edge.out[0] * 0.08, edge.mid[1] + edge.out[1] * 0.08];
    S.box(gp[0], gp[1], y0 + 4.0, y0 + 18.8, edge.len * 0.72, 0.1, edge.ang, glass);
    const fins = Math.max(2, Math.round(edge.len / 3.2));
    for (let k = 0; k <= fins; k++) {
      const along = (edge.len * k) / fins;
      const fp: [number, number] = [
        edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.18,
        edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.18,
      ];
      S.box(fp[0], fp[1], y0 + 3.5, y0 + 19.8, 0.24, 0.34, edge.ang, terraFin);
    }
    lights.warm.box(gp[0], gp[1], y0 + 19.8, y0 + 20.3, edge.len * 0.75, 0.08, edge.ang, [1, 1, 1]);
  }
  S.prism(shrinkRing(m.ring, 0.62, m.cx, m.cz), y0 + 20.5, y0 + 23.0, stone, hex('#8d8982'), { topKind: KIND.FLAT });
}

function buildFrancisXavierChurch(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Giáo xứ Phanxicô Xavier: cream-ivory Neo-Gothic nave & curved apse + slate pitched roof + front bell tower (24 m)
  const stone = hex('#ece5d6');
  const trim = hex('#f6f2e8');
  const slate = hex('#454c54');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.CIVIC;
  S.prism(m.ring, m.baseY, y0 + 11.0, stone, shade(slate, 0.88), { topKind: KIND.TILE });

  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(m.cx, m.cz, m.box.w * 0.82, m.box.d * 0.82, m.box.a, y0 + 11.0, 4.2, slate, {
      over: 0.6,
      fascia: 0.22,
      fasciaCol: trim,
      ridgeCol: hex('#cfd5dc'),
      hips: true,
    });
  });

  // Bell tower rising cleanly at the NE entrance end
  S.kind = KIND.PLAIN;
  const [bx, bz] = localPt(m, -m.box.w * 0.34, 0);
  S.box(bx, bz, y0 + 11.0, y0 + 20.5, 6.2, 6.2, m.box.a, stone, { top: trim });
  S.box(bx, bz, y0 + 15.5, y0 + 19.2, 2.2, 6.4, m.box.a, hex('#2d3740'));
  S.box(bx, bz, y0 + 15.5, y0 + 19.2, 6.4, 2.2, m.box.a, hex('#2d3740'));
  S.box(bx, bz, y0 + 20.5, y0 + 24.8, 5.2, 5.2, m.box.a, slate, { taper: 0.12 });
  // Cross finial
  S.box(bx, bz, y0 + 24.8, y0 + 26.8, 0.2, 0.2, m.box.a, hex('#e8cf7a'));
  S.box(bx, bz, y0 + 25.7, y0 + 25.95, 1.1, 0.2, m.box.a, hex('#e8cf7a'));
  lights.gold.box(bx, bz, y0 + 16.0, y0 + 18.8, 1.8, 6.5, m.box.a, [1, 1, 1]);
}

function buildLieuQuan(S: Buf, lights: LightCollector, m: RingMetrics) {
  // TT Văn hóa Phật giáo Liễu Quán: double-tiered traditional Buddhist cultural hall with golden ridge
  const ochre = hex('#ebd8a6');
  const trim = hex('#f4ead0');
  const tile = hex('#9a5234');
  const gold = hex('#e5c364');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.CIVIC;
  S.prism(m.ring, m.baseY, y0 + 8.5, ochre, shade(tile, 0.85), { topKind: KIND.TILE });

  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(m.cx, m.cz, m.box.w * 0.96, m.box.d * 0.96, m.box.a, y0 + 8.5, 2.5, tile, {
      flare: 0.35,
      over: 1.0,
      fascia: 0.24,
      fasciaCol: trim,
      ridgeCol: gold,
      hips: true,
    });
    S.hip(m.cx, m.cz, m.box.w * 0.56, m.box.d * 0.56, m.box.a, y0 + 11.0, 2.4, tile, {
      flare: 0.4,
      over: 0.9,
      fascia: 0.22,
      fasciaCol: trim,
      ridgeCol: gold,
      hips: true,
    });
  });
  S.kind = KIND.PLAIN;
  lights.gold.box(m.cx, m.cz, y0 + 8.2, y0 + 8.5, m.box.w * 0.72, m.box.d * 0.72, m.box.a, [1, 1, 1]);
}

// ---------------- Additional Google-Maps-referenced Central Huế Builders ----------------

function buildCaodaiTemple(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Thánh thất Cao Đài Thừa Thiên Huế: saffron-yellow walls, rose-coral pilasters, sky-blue trim, twin bell towers + dome
  const saffron = hex('#f3da84');
  const roseTrim = hex('#dc7c6e');
  const skyBlue = hex('#5ba0d4');
  const cream = hex('#fbf5e4');
  const roofCol = hex('#b84f36');
  const gold = hex('#e8c358');
  const y0 = m.floorY;

  drawBasePlinth(S, m, 0.8, hex('#d4c7ad'), cream, KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.CIVIC;
  S.prism(m.ring, y0 + 0.8, y0 + 10.6, saffron, shade(roofCol, 0.85), { topKind: KIND.TILE });

  drawEdgeColonadeDetails(S, m, y0 + 0.8, y0 + 10.6, {
    bayWidth: 4.5,
    pilasterCol: roseTrim,
    shutterCol: skyBlue,
    trimCol: cream,
    awningCol: skyBlue,
    floors: 2,
    arcadeH: 4.6,
    floodLight: lights.gold,
  });

  // Main pitched sanctuary roof safely inside ring
  placeSafeWingHips(S, m, y0 + 10.6, 3.2, roofCol, cream, 0.3);

  // Twin square front bell towers (Nghênh Phong Đài) + central octagonal sanctuary dome (Bát Quái Đài)
  S.kind = KIND.PLAIN;
  const towerOffU = Math.min(m.box.w * 0.3, 11.5);
  for (const sgnV of [-1, 1]) {
    const [tx, tz] = localPt(m, -towerOffU, sgnV * Math.min(m.box.d * 0.28, 3.8));
    if (boxInsideRing(tx, tz, 4.4, 4.4, m.box.a, m.ring, 0.2)) {
      S.box(tx, tz, y0 + 10.4, y0 + 15.8, 3.8, 3.8, m.box.a, saffron, { top: cream });
      S.box(tx, tz, y0 + 13.0, y0 + 14.6, 3.92, 2.0, m.box.a, skyBlue);
      S.box(tx, tz, y0 + 13.0, y0 + 14.6, 2.0, 3.92, m.box.a, skyBlue);
      S.box(tx, tz, y0 + 15.8, y0 + 18.6, 3.4, 3.4, m.box.a, roseTrim, { taper: 0.14 });
      S.cyl(tx, tz, y0 + 18.6, y0 + 19.8, 0.16, 0.05, 6, gold);
      lights.gold.box(tx, tz, y0 + 13.2, y0 + 14.4, 1.4, 3.96, m.box.a, [1, 1, 1]);
    }
  }
  const [dx, dz] = localPt(m, m.box.w * 0.16, 0);
  if (boxInsideRing(dx, dz, 7.0, 7.0, m.box.a, m.ring, 0.25)) {
    S.cyl(dx, dz, y0 + 10.6, y0 + 14.4, 3.2, 3.2, 8, cream);
    S.cyl(dx, dz, y0 + 14.4, y0 + 16.8, 3.2, 1.1, 8, skyBlue);
    S.cyl(dx, dz, y0 + 16.8, y0 + 18.2, 0.25, 0.06, 8, gold);
    lights.gold.box(dx, dz, y0 + 13.6, y0 + 14.2, 5.2, 5.2, m.box.a, [1, 1, 1]);
  }
}

function buildArenaDome(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Nhà thi đấu Trung Tâm Huế (101 x 81 m): travertine glazed concourse + cobalt-crimson accents + tortoise-shell silver space-frame vault
  const plinthCol = hex('#535b64');
  const wallCol = hex('#EAE4D7');
  const glass = hex('#426882');
  const cobalt = hex('#1d5da8');
  const crimson = hex('#c42e35');
  const vaultCol = hex('#8899AA');
  const silverRib = hex('#D0D7DE');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.MODERN;
  S.prism(m.ring, m.baseY, y0 + 14.5, wallCol, shade(vaultCol, 0.9), { topKind: KIND.FLAT, parapet: 0.8 });

  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + 4.4, plinthCol, plinthCol, { top: false });
  for (const edge of m.edges) {
    if (edge.len < 6) continue;
    const mid: [number, number] = [edge.mid[0] + edge.out[0] * 0.05, edge.mid[1] + edge.out[1] * 0.05];
    S.box(mid[0], mid[1], y0 + 4.8, y0 + 11.4, edge.len * 0.84, 0.08, edge.ang, glass);
    S.box(mid[0], mid[1], y0 + 11.6, y0 + 13.2, edge.len * 0.92, 0.1, edge.ang, cobalt);
    S.box(mid[0], mid[1], y0 + 13.3, y0 + 14.2, edge.len * 0.92, 0.1, edge.ang, crimson);
    const fins = Math.max(4, Math.round(edge.len / 5.5));
    for (let k = 0; k <= fins; k++) {
      const along = (edge.len * k) / fins;
      const fp: [number, number] = [edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.06, edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.06];
      S.box(fp[0], fp[1], y0 + 4.4, y0 + 14.5, 0.45, 0.14, edge.ang, silverRib);
    }
    lights.cool.box(mid[0], mid[1], y0 + 14.0, y0 + 14.4, edge.len * 0.82, 0.06, edge.ang, [1, 1, 1]);
  }

  // Sculpted stepped vault tiers strictly inside m.ring
  const tier1 = shrinkRing(m.ring, 0.88, m.cx, m.cz);
  const tier2 = shrinkRing(m.ring, 0.72, m.cx, m.cz);
  const tier3 = shrinkRing(m.ring, 0.52, m.cx, m.cz);
  S.prism(tier1, y0 + 14.5, y0 + 18.8, vaultCol, silverRib, { topKind: KIND.FLAT });
  S.prism(tier2, y0 + 18.8, y0 + 23.2, shade(vaultCol, 1.08), silverRib, { topKind: KIND.FLAT });
  S.prism(tier3, y0 + 23.2, y0 + 27.6, silverRib, hex('#eef3f7'), { topKind: KIND.FLAT, parapet: 0.4 });
  for (let u = -m.box.w * 0.36; u <= m.box.w * 0.36; u += 10) {
    const [rx, rz] = localPt(m, u, 0);
    if (boxInsideRing(rx, rz, 1.4, m.box.d * 0.65, m.box.a, tier1, 0.5)) {
      S.box(rx, rz, y0 + 18.8, y0 + 23.5, 1.1, m.box.d * 0.62, m.box.a, silverRib);
    }
  }
  lights.gold.box(m.cx, m.cz, y0 + 27.4, y0 + 27.8, m.box.w * 0.36, m.box.d * 0.24, m.box.a, [1, 1, 1]);
}

function buildThuanHoaCivic(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // UBND Quận Thuận Hóa / Trung tâm Hành chính công (Tố Hữu): grand cream-gold civic architecture + crimson flag portico
  const wall = variant === 0 ? hex('#efe0b6') : hex('#e9dfc8');
  const trim = hex('#f8f3e6');
  const glass = hex('#446b82');
  const roofCol = variant === 0 ? hex('#964733') : hex('#506072');
  const gold = hex('#dfc068');
  const y0 = m.floorY;
  const eaveH = Math.max(9.5, h - 4.2);

  drawBasePlinth(S, m, 0.85, hex('#bfb49c'), hex('#dfd6c2'), KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.85, y0 + eaveH, wall, shade(roofCol, 0.88), { topKind: KIND.TILE, parapet: 0.6 });

  drawEdgeColonadeDetails(S, m, y0 + 0.85, y0 + eaveH, {
    bayWidth: 5.0,
    pilasterCol: trim,
    shutterCol: glass,
    trimCol: trim,
    awningCol: variant === 0 ? hex('#a83232') : hex('#2c5d88'),
    floors: Math.max(3, Math.round(eaveH / 4.2)),
    arcadeH: 4.5,
    floodLight: lights.gold,
  });

  if (variant === 0) {
    // Stepped upper civic tower core & royal terracotta crown strictly inside m.ring
    const capRing = shrinkRing(m.ring, 0.72, m.cx, m.cz);
    S.kind = KIND.PLAIN;
    S.prism(capRing, y0 + eaveH, y0 + h - 2.6, wall, trim, { topKind: KIND.FLAT });
    if (boxInsideRing(m.cx, m.cz, 24, 16, m.box.a, capRing, 0.4)) {
      S.joined(() => {
        S.kind = KIND.TILE;
        S.hip(m.cx, m.cz, 22, 14, m.box.a, y0 + h - 2.6, 2.8, roofCol, {
          flare: 0.25, over: 0.5, fascia: 0.22, fasciaCol: gold, ridgeCol: gold, hips: true,
        });
      });
    }
    S.kind = KIND.PLAIN;
    S.cyl(m.cx, m.cz, y0 + h, y0 + h + 6.0, 0.12, 0.06, 6, hex('#dfe4ea'));
    S.box(m.cx + 0.75, m.cz, y0 + h + 4.4, y0 + h + 5.7, 1.5, 0.06, 0, hex('#d42428'));
  } else {
    placeSafeWingHips(S, m, y0 + eaveH, 3.6, roofCol, trim, 0.32);
  }
}

function buildPetrolStation(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Cửa Hàng Xăng Dầu Số 1 (Petrolimex): crisp white station office + signature cobalt blue & bright orange canopy + fuel pumps
  const concrete = hex('#d2cdc4');
  const white = hex('#f4f6f9');
  const pBlue = hex('#0f4d9c');
  const pOrange = hex('#f26a1b');
  const darkTrim = hex('#343c44');
  const y0 = m.floorY;

  drawBasePlinth(S, m, 0.45, hex('#9a968e'), concrete, KIND.FLAT);

  // Back convenience/office shop strictly inside m.ring
  const [sx, sz] = localPt(m, -m.box.w * 0.26, 0);
  if (boxInsideRing(sx, sz, 11, Math.min(18, m.box.d * 0.65), m.box.a, m.ring, 0.35)) {
    const sw = 10.5, sd = Math.min(16, m.box.d * 0.62);
    S.kind = KIND.PLAIN;
    S.box(sx, sz, y0 + 0.45, y0 + 5.2, sw, sd, m.box.a, white, { top: hex('#c4c9cf'), topKind: KIND.FLAT });
    S.box(sx, sz, y0 + 4.3, y0 + 5.2, sw + 0.1, sd + 0.1, m.box.a, pBlue);
    S.box(sx, sz, y0 + 3.9, y0 + 4.3, sw + 0.1, sd + 0.1, m.box.a, pOrange);
    S.box(sx, sz, y0 + 0.7, y0 + 3.3, sw * 0.72, sd + 0.08, m.box.a, hex('#375a75'));
  }

  // Petrolimex canopy over forecourt (checked inside ring)
  const [cx, cz] = localPt(m, m.box.w * 0.12, 0);
  const cw = Math.min(26, m.box.w * 0.52);
  const cd = Math.min(20, m.box.d * 0.58);
  if (boxInsideRing(cx, cz, cw, cd, m.box.a, m.ring, 0.25)) {
    S.kind = KIND.PLAIN;
    // Steel canopy pillars + fuel pump islands
    for (const pu of [-cw * 0.28, cw * 0.28]) {
      for (const pv of [-cd * 0.26, cd * 0.26]) {
        const [px, pz] = localPt(m, m.box.w * 0.12 + pu, pv);
        S.box(px, pz, y0 + 0.45, y0 + 5.6, 0.55, 0.55, m.box.a, white);
      }
      // Pump island + twin orange/blue dispensers
      const [ix, iz] = localPt(m, m.box.w * 0.12 + pu, 0);
      S.box(ix, iz, y0 + 0.45, y0 + 0.75, 1.5, cd * 0.55, m.box.a, concrete);
      S.box(ix, iz, y0 + 0.75, y0 + 2.35, 0.85, 1.3, m.box.a, pOrange);
      S.box(ix, iz, y0 + 2.0, y0 + 2.45, 0.9, 1.35, m.box.a, pBlue);
    }
    // High colorful canopy slab
    S.box(cx, cz, y0 + 5.6, y0 + 6.9, cw, cd, m.box.a, pBlue, { top: white, topKind: KIND.FLAT });
    S.box(cx, cz, y0 + 5.6, y0 + 6.05, cw + 0.08, cd + 0.08, m.box.a, pOrange);
    S.box(cx, cz, y0 + 6.05, y0 + 6.18, cw + 0.08, cd + 0.08, m.box.a, darkTrim);
    lights.cool.box(cx, cz, y0 + 5.52, y0 + 5.6, cw * 0.82, cd * 0.82, m.box.a, [1, 1, 1]);
  }
}

function buildBookPavilion(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Không Gian Sách và Văn Hóa Huế (23-25 Lê Lợi): warm Indochine cream, timber columns, terracotta roof & cozy café glow
  const cream = hex('#f3e5c2');
  const timber = hex('#5a3926');
  const glass = hex('#3d5e72');
  const roofCol = hex('#a44834');
  const awning = hex('#1f6356');
  const trim = hex('#f8f2e2');
  const y0 = m.floorY;

  drawBasePlinth(S, m, 0.55, hex('#b6a88e'), hex('#dfd4bc'), KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.55, y0 + 5.6, cream, shade(roofCol, 0.85), { topKind: KIND.TILE });

  drawEdgeColonadeDetails(S, m, y0 + 0.55, y0 + 5.6, {
    bayWidth: 3.6,
    pilasterCol: timber,
    shutterCol: glass,
    trimCol: trim,
    awningCol: awning,
    floors: 1,
    arcadeH: 4.8,
    floodLight: lights.warm,
  });

  placeSafeWingHips(S, m, y0 + 5.6, 2.5, roofCol, trim, 0.3);
}

function buildBrandCafe(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Phuc Long Coffee & Tea flagship: warm cream limestone + signature dark forest-emerald brand fascia & wood louvers
  const limestone = hex('#eee4d0');
  const emerald = hex('#185e3a');
  const timber = hex('#7c5236');
  const glass = hex('#344e5c');
  const y0 = m.floorY;
  const h = 11.4;

  S.base = m.floorRise;
  S.kind = KIND.MODERN;
  S.prism(m.ring, m.baseY, y0 + h - 1.2, limestone, hex('#8d9196'), { topKind: KIND.FLAT, parapet: 0.7 });

  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    if (edge.len < 4.5) continue;
    const mid: [number, number] = [edge.mid[0] + edge.out[0] * 0.04, edge.mid[1] + edge.out[1] * 0.04];
    S.box(mid[0], mid[1], y0 + 0.4, y0 + 4.4, edge.len * 0.84, 0.08, edge.ang, glass);
    S.box(mid[0], mid[1], y0 + 4.5, y0 + 5.7, edge.len * 0.96, 0.12, edge.ang, emerald);
    S.box(mid[0], mid[1], y0 + 6.0, y0 + 9.4, edge.len * 0.82, 0.08, edge.ang, glass);
    S.box(mid[0], mid[1], y0 + 9.5, y0 + h - 1.1, edge.len * 0.98, 0.12, edge.ang, emerald);
    const louvers = Math.max(3, Math.round(edge.len / 2.2));
    for (let k = 0; k <= louvers; k++) {
      const along = (edge.len * k) / louvers;
      const lp: [number, number] = [edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.06, edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.06];
      S.box(lp[0], lp[1], y0 + 5.8, y0 + 9.5, 0.22, 0.14, edge.ang, timber);
    }
    lights.warm.box(mid[0], mid[1], y0 + 4.7, y0 + 5.4, edge.len * 0.72, 0.06, edge.ang, [1, 1, 1]);
  }
  S.prism(shrinkRing(m.ring, 0.68, m.cx, m.cz), y0 + h - 1.2, y0 + h, timber, hex('#70767d'), { topKind: KIND.FLAT });
}

function buildAcbBank(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Ngân hàng Á Châu (ACB): crisp white aluminum facade + signature cobalt-blue vertical fin & fascia band
  const white = hex('#f3f6fa');
  const acbBlue = hex('#1257a8');
  const glass = hex('#426b8c');
  const y0 = m.floorY;
  const h = 10.5;

  S.base = m.floorRise;
  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + h, white, hex('#a2aab4'), { topKind: KIND.FLAT, parapet: 0.6 });

  for (const edge of m.edges) {
    if (edge.len < 4) continue;
    const mid: [number, number] = [edge.mid[0] + edge.out[0] * 0.04, edge.mid[1] + edge.out[1] * 0.04];
    S.box(mid[0], mid[1], y0 + 0.3, y0 + 3.6, edge.len * 0.78, 0.08, edge.ang, glass);
    S.box(mid[0], mid[1], y0 + 3.7, y0 + 4.9, edge.len * 0.96, 0.12, edge.ang, acbBlue);
    S.box(mid[0], mid[1], y0 + 5.2, y0 + 8.9, edge.len * 0.78, 0.08, edge.ang, glass);
    S.box(mid[0], mid[1], y0 + h - 0.8, y0 + h, edge.len * 0.98, 0.12, edge.ang, acbBlue);
    const sp: [number, number] = [edge.p[0] + edge.tan[0] * 0.8 + edge.out[0] * 0.06, edge.p[1] + edge.tan[1] * 0.8 + edge.out[1] * 0.06];
    S.box(sp[0], sp[1], y0 + 0.3, y0 + h, 0.85, 0.14, edge.ang, acbBlue);
    lights.cool.box(mid[0], mid[1], y0 + 3.9, y0 + 4.6, edge.len * 0.7, 0.05, edge.ang, [1, 1, 1]);
  }
}

function buildDienMayXanh(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Modern retail supermarket at 1 Hà Nội: blue-and-yellow fascia, glazed showroom,
  // white aluminium frame and a covered entrance facing the street.
  const blue = hex('#006bb7');
  const blueDeep = hex('#004b91');
  const yellow = hex('#ffd500');
  const white = hex('#f4f7f8');
  const glass = hex('#4b7188');
  const grey = hex('#8e969b');
  const y0 = m.floorY;
  const h = 10.5;

  drawBasePlinth(S, m, 0.55, hex('#aaa9a2'), hex('#d8d9d4'), KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.MODERN;
  S.prism(m.ring, y0 + 0.55, y0 + h, white, grey, { topKind: KIND.FLAT, parapet: 0.7 });

  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    if (edge.len < 5) continue;
    const mid: [number, number] = [edge.mid[0] + edge.out[0] * 0.08, edge.mid[1] + edge.out[1] * 0.08];
    S.box(mid[0], mid[1], y0 + 0.7, y0 + 4.8, edge.len * 0.88, 0.10, edge.ang, glass);
    S.box(mid[0], mid[1], y0 + 5.0, y0 + 6.45, edge.len * 0.96, 0.16, edge.ang, blue);
    S.box(mid[0], mid[1], y0 + 6.45, y0 + 7.15, edge.len * 0.96, 0.18, edge.ang, yellow);
    S.box(mid[0], mid[1], y0 + 7.35, y0 + h - 0.2, edge.len * 0.82, 0.10, edge.ang, glass);

    const fins = Math.max(3, Math.round(edge.len / 3.4));
    for (let k = 0; k <= fins; k++) {
      const along = (edge.len * k) / fins;
      const [px, pz] = [
        edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.13,
        edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.13,
      ];
      S.box(px, pz, y0 + 0.7, y0 + h - 0.2, 0.22, 0.22, edge.ang, blueDeep);
    }
    lights.cool.box(mid[0], mid[1], y0 + 5.2, y0 + 6.0, edge.len * 0.68, 0.06, edge.ang, [1, 1, 1]);
  }

  S.kind = KIND.PLAIN;
  S.box(m.cx, m.cz + m.box.d * 0.48, y0 + 4.2, y0 + 6.2, Math.min(14, m.box.w * 0.62), 0.28, m.box.a, blue);
  S.box(m.cx, m.cz + m.box.d * 0.48, y0 + 6.2, y0 + 7.0, Math.min(14, m.box.w * 0.62), 0.30, m.box.a, yellow);
  S.box(m.cx, m.cz + m.box.d * 0.58, y0 + 0.8, y0 + 4.1, 7.2, 0.16, m.box.a, glass);
}

function buildPagodaHall(S: Buf, lights: LightCollector, m: RingMetrics) {
  // Chùa Phú Hội: saffron stucco hall, vermilion timber columns, two-tiered glazed terracotta lotus roof
  const saffron = hex('#ecd07a');
  const vermilion = hex('#943126');
  const roofCol = hex('#b44f35');
  const gold = hex('#ecc85e');
  const trim = hex('#f6ecd0');
  const y0 = m.floorY;

  drawBasePlinth(S, m, 0.75, hex('#b9ad96'), trim, KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.CIVIC;
  S.prism(m.ring, y0 + 0.75, y0 + 7.6, saffron, shade(roofCol, 0.85), { topKind: KIND.TILE });

  drawEdgeColonadeDetails(S, m, y0 + 0.75, y0 + 7.6, {
    bayWidth: 4.0,
    pilasterCol: vermilion,
    shutterCol: hex('#5e2e24'),
    trimCol: trim,
    floors: 2,
    arcadeH: 3.6,
    floodLight: lights.gold,
  });

  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(m.cx, m.cz, m.box.w * 0.92, m.box.d * 0.92, m.box.a, y0 + 7.6, 2.5, roofCol, {
      flare: 0.38, over: 0.45, fascia: 0.24, fasciaCol: trim, ridgeCol: gold, hips: true,
    });
    S.hip(m.cx, m.cz, m.box.w * 0.56, m.box.d * 0.56, m.box.a, y0 + 10.1, 2.4, shade(roofCol, 1.06), {
      flare: 0.42, over: 0.45, fascia: 0.22, fasciaCol: trim, ridgeCol: gold, hips: true,
    });
  });
}

function buildHeritageMansion(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // Heritage imperial/garden buildings: Bảo tồn Di tích (0), Tuệ Tĩnh Đường (1), Phủ Tùng Thiện Vương (2), Miếu Long Thuyền (3)
  const walls = [hex('#f0dc98'), hex('#ebd488'), hex('#e5d2a4'), hex('#efd98c')];
  const roofs = [hex('#9c4432'), hex('#a84d35'), hex('#6e483c'), hex('#984836')];
  const shutters = [hex('#2c4b3d'), hex('#4e382c'), hex('#463226'), hex('#662b23')];
  const wall = walls[variant % walls.length];
  const roof = roofs[variant % roofs.length];
  const shutter = shutters[variant % shutters.length];
  const trim = hex('#f6efe0');
  const y0 = m.floorY;
  const eaveH = Math.max(2.6, h - (h < 7 ? 1.8 : 2.8));
  const rectness = m.area / Math.max(1, m.box.w * m.box.d);
  const flatTop = rectness < 0.78 ? hex('#d2cec4') : shade(roof, 0.85);

  drawBasePlinth(S, m, 0.55, hex('#bfb39c'), trim, KIND.FLAT);
  S.base = m.floorRise;
  S.kind = h < 7 ? KIND.TIMBER : KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.55, y0 + eaveH, wall, flatTop, { topKind: rectness < 0.78 ? KIND.FLAT : KIND.TILE });

  if (m.box.w >= 8 && m.box.d >= 6) {
    drawEdgeColonadeDetails(S, m, y0 + 0.55, y0 + eaveH, {
      bayWidth: 3.8,
      pilasterCol: variant >= 2 ? hex('#5c3928') : trim,
      shutterCol: shutter,
      trimCol: trim,
      floors: Math.max(1, Math.round((eaveH - 0.5) / 3.8)),
      arcadeH: Math.min(3.5, eaveH - 0.6),
      floodLight: lights.warm,
    });
  }
  placeSafeWingHips(S, m, y0 + eaveH, h - eaveH, roof, trim, 0.3);
}

function buildHueShophouse(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // Colorful Phố Tây / Đập Đá restaurant & shophouse facades with bright awnings & shuttered windows
  const walls = [hex('#eab38f'), hex('#8ec6d2'), hex('#f0da8e')];
  const awnings = [hex('#b8342e'), hex('#1d6d7a'), hex('#2a7c4d')];
  const roofs = [hex('#9e4834'), hex('#4d5e6d'), hex('#924938')];
  const wall = walls[variant % walls.length];
  const awning = awnings[variant % awnings.length];
  const roof = roofs[variant % roofs.length];
  const trim = hex('#f8f3e6');
  const y0 = m.floorY;
  const eaveH = Math.max(3.2, h - 2.0);
  const rectness = m.area / Math.max(1, m.box.w * m.box.d);
  const flatTop = rectness < 0.78 ? hex('#d2cec4') : shade(roof, 0.86);

  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, m.baseY, y0 + eaveH, wall, flatTop, { topKind: rectness < 0.78 ? KIND.FLAT : KIND.TILE });

  drawEdgeColonadeDetails(S, m, y0, y0 + eaveH, {
    bayWidth: 3.8,
    pilasterCol: trim,
    shutterCol: hex('#2d4d42'),
    trimCol: trim,
    awningCol: awning,
    floors: Math.max(1, Math.round(eaveH / 3.5)),
    arcadeH: Math.min(3.6, eaveH - 0.5),
    floodLight: lights.warm,
  });
  placeSafeWingHips(S, m, y0 + eaveH, 2.0, roof, trim, 0.25);
}

function buildSchoolColonial(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // Trường THPT Hai Bà Trưng (hồng phấn ấm / vàng kem #E6C27A, cửa xanh rêu #344E41, ngói nâu đỏ #8B3A2B) + ĐH Sư phạm / Nguyễn Chí Diểu / ĐH Huế / Nguyễn Trường Tộ
  const walls = [hex('#F0D2BD'), hex('#E8CA8A'), hex('#E5C687'), hex('#efd6b8')];
  const roofs = [hex('#8B3A2B'), hex('#8B3A2B'), hex('#943B2E'), hex('#8e4434')];
  const shutters = [hex('#344E41'), hex('#344E41'), hex('#2D4A3E'), hex('#2b4a3c')];
  const awnings = [hex('#344E41'), hex('#344E41'), hex('#265b82'), hex('#7c3832')];
  const wall = walls[variant % walls.length];
  const roof = roofs[variant % roofs.length];
  const shutter = shutters[variant % shutters.length];
  const awning = awnings[variant % awnings.length];
  const trim = hex('#F6F1E2');
  const y0 = m.floorY;
  const eaveH = Math.max(6.2, h - 2.8);
  const rectness = m.area / Math.max(1, m.box.w * m.box.d);
  const flatTop = rectness < 0.78 ? hex('#d2cec4') : shade(roof, 0.85);

  drawBasePlinth(S, m, 0.65, hex('#bfb39f'), hex('#dfd6c5'), KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.65, y0 + eaveH, wall, flatTop, { topKind: rectness < 0.78 ? KIND.FLAT : KIND.TILE });

  drawEdgeColonadeDetails(S, m, y0 + 0.65, y0 + eaveH, {
    bayWidth: 4.2,
    pilasterCol: trim,
    shutterCol: shutter,
    trimCol: trim,
    awningCol: variant === 0 || variant === 3 ? awning : null,
    floors: Math.max(2, Math.round((eaveH - 0.6) / 3.8)),
    arcadeH: 3.6,
    floodLight: lights.warm,
  });

  placeSafeWingHips(S, m, y0 + eaveH, 2.8, roof, trim, 0.25);

  // Symmetric heritage clock pavilion on Hai Bà Trưng Nhà hiệu bộ / ĐH Huế 03 Lê Lợi
  if ((variant === 0 || variant === 3) && boxInsideRing(m.cx, m.cz, 5.2, 5.2, m.box.a, m.ring, 0.2)) {
    const clockGreen = hex('#243846');
    const clockGold = hex('#e6b83e');
    S.kind = KIND.PLAIN;
    S.box(m.cx, m.cz, y0 + eaveH, y0 + eaveH + 2.6, 4.4, 4.4, m.box.a, trim);
    S.box(m.cx, m.cz, y0 + eaveH + 0.65, y0 + eaveH + 2.0, 4.5, 1.5, m.box.a, clockGreen);
    S.box(m.cx, m.cz, y0 + eaveH + 0.65, y0 + eaveH + 2.0, 1.5, 4.5, m.box.a, clockGreen);
    S.box(m.cx, m.cz, y0 + eaveH + 2.6, y0 + eaveH + 3.0, 4.9, 4.9, m.box.a, roof);
    lights.gold.box(m.cx, m.cz, y0 + eaveH + 0.85, y0 + eaveH + 1.85, 4.54, 1.2, m.box.a, [1, 1, 1]);
    lights.gold.box(m.cx, m.cz, y0 + eaveH + 0.85, y0 + eaveH + 1.85, 1.2, 4.54, m.box.a, [1, 1, 1]);
    if (variant === 0) {
      S.box(m.cx, m.cz, y0 + eaveH + 1.25, y0 + eaveH + 1.45, 4.56, 0.2, m.box.a, clockGold);
      S.box(m.cx, m.cz, y0 + eaveH + 1.25, y0 + eaveH + 1.45, 0.2, 4.56, m.box.a, clockGold);
    }
  }
}

function buildHaiBaTrungEntrance(S: Buf, lights: LightCollector, group: THREE.Group) {
  // Cổng Trường THPT Hai Bà Trưng (14 Lê Lợi) facing NW (-u) cleanly along Đường Lê Lợi
  const originX = -466.34;
  const originZ = 817.50;
  const hbtAng = 0.8476; // u = +SE into campus, -u = NW onto Lê Lợi; v = SW->NE along Lê Lợi
  const ux = Math.cos(hbtAng), uz = Math.sin(hbtAng);
  const vx = -uz, vz = ux;
  const fenceAng = hbtAng + Math.PI / 2; // box length runs along v (parallel to Lê Lợi)
  const pt = (u: number, v: number): [number, number] => [
    originX + ux * u + vx * v,
    originZ + uz * u + vz * v,
  ];

  const gateU = -33.8; // 4.2m inside Lê Lợi SE asphalt edge (-38.0)
  const gateV = 34.0;
  const dustyRose = hex('#C9827C');
  const cream = hex('#F4EFE2');
  const emerald = hex('#2B5B4A');
  const iron = hex('#3F4A46');
  const roofTile = hex('#8E3B2E');
  const gold = hex('#E5BF58');
  const flagRed = hex('#D42428');

  S.kind = KIND.PLAIN;

  // Quad monumental piers framing central vehicle arch + twin pedestrian side arches
  for (const dv of [-8.2, -4.4, 4.4, 8.2]) {
    const [px, pz] = pt(gateU, gateV + dv);
    const py = groundHeightAt(px, pz);
    const isMain = Math.abs(dv) < 5.0;
    const pw = isMain ? 1.05 : 0.88;
    const ph = isMain ? 5.15 : 3.95;
    S.box(px, pz, py - 0.1, py + ph, pw, pw, fenceAng, dustyRose);
    S.box(px, pz, py + ph, py + ph + 0.32, pw + 0.24, pw + 0.24, fenceAng, cream);
    S.cyl(px, pz, py + ph + 0.32, py + ph + 0.78, 0.22, 0.08, 8, gold);
  }

  const [gCx, gCz] = pt(gateU, gateV);
  const gCy = groundHeightAt(gCx, gCz);
  // Side arch lintels
  for (const sv of [-6.3, 6.3]) {
    const [ax, az] = pt(gateU, gateV + sv);
    S.box(ax, az, gCy + 3.1, gCy + 3.9, 3.6, 0.62, fenceAng, dustyRose);
    S.box(ax, az, gCy + 3.9, gCy + 4.15, 3.8, 0.72, fenceAng, cream);
  }
  // Main portal header beam + emerald frieze + pitched Huế tile canopy
  S.box(gCx, gCz, gCy + 4.25, gCy + 5.2, 9.6, 0.78, fenceAng, dustyRose);
  S.box(gCx, gCz, gCy + 4.35, gCy + 5.1, 7.6, 0.84, fenceAng, emerald);
  S.kind = KIND.TILE;
  S.hip(gCx, gCz, 10.6, 2.0, fenceAng, gCy + 5.2, 1.25, roofTile, {
    flare: 0.14, over: 0.3, fascia: 0.16, fasciaCol: cream, ridgeCol: gold, hips: true,
  });
  S.kind = KIND.PLAIN;
  lights.gold.box(gCx, gCz, gCy + 4.2, gCy + 4.4, 8.8, 0.88, fenceAng, [1, 1, 1]);

  // Signboard facing NW onto Lê Lợi (-ux, -uz)
  const [sx, sz] = pt(gateU - 0.44, gateV);
  const hbtTex = makeSignCanvasTexture(
    '#235140',
    '#e8dec8',
    '#fff8ea',
    ['TRƯỜNG THPT HAI BÀ TRƯNG', '14 LÊ LỢI • THÀNH PHỐ HUẾ'],
    '#f2cb64',
  );
  addOrientedSignPlane(group, sx, gCy + 4.72, sz, -ux, -uz, 7.2, 0.82, hbtTex);

  // Ground-anchored flagpole cleanly inside courtyard behind the main gate
  const [poleX, poleZ] = pt(-27.5, gateV);
  const poleY = groundHeightAt(poleX, poleZ);
  S.cyl(poleX, poleZ, poleY - 0.1, poleY + 0.55, 0.55, 0.45, 8, cream);
  S.cyl(poleX, poleZ, poleY + 0.55, poleY + 10.4, 0.08, 0.045, 8, hex('#e2e6ea'));
  const [flagX, flagZ] = pt(-27.5, gateV + 0.9);
  S.box(flagX, flagZ, poleY + 8.95, poleY + 10.15, 1.8, 0.06, fenceAng, flagRed);

  // Flanking dusty-rose & ivory balustrade fence along Lê Lợi (v ∈ [-14, 25.2] and [42.8, 96])
  const fenceRuns: [number, number][] = [
    [-14.0, gateV - 8.8],
    [gateV + 8.8, 96.0],
  ];
  for (const [v0, v1] of fenceRuns) {
    const midV = (v0 + v1) * 0.5;
    const len = v1 - v0;
    const [fx, fz] = pt(gateU, midV);
    const fy = groundHeightAt(fx, fz);
    S.box(fx, fz, fy - 0.1, fy + 0.68, len, 0.44, fenceAng, dustyRose);
    S.box(fx, fz, fy + 0.68, fy + 0.84, len, 0.52, fenceAng, cream);
    S.box(fx, fz, fy + 1.82, fy + 1.96, len, 0.12, fenceAng, iron);
    S.box(fx, fz, fy + 1.12, fy + 1.22, len, 0.1, fenceAng, iron);
    for (let v = v0 + 1.2; v <= v1 - 1.0; v += 2.2) {
      const [bx, bz] = pt(gateU, v);
      S.box(bx, bz, fy + 0.84, fy + 1.96, 0.09, 0.09, fenceAng, iron);
    }
    const piers = Math.max(2, Math.round(len / 9.2));
    for (let k = 0; k <= piers; k++) {
      const pv = v0 + (len * k) / piers;
      const [px, pz] = pt(gateU, pv);
      const py = groundHeightAt(px, pz);
      S.box(px, pz, py - 0.1, py + 2.35, 0.64, 0.64, fenceAng, dustyRose);
      S.box(px, pz, py + 2.35, py + 2.55, 0.78, 0.78, fenceAng, cream);
      lights.warm.box(px, pz, py + 2.55, py + 2.82, 0.3, 0.3, fenceAng, [1, 1, 1]);
    }
  }
}

function buildSchoolShed(S: Buf, m: RingMetrics) {
  // Open bicycle/motorbike shelters at Hai Bà Trưng: concrete slab + steel columns + blue corrugated pitched roof
  const slab = hex('#c9c3b6');
  const steel = hex('#5c6670');
  const roofBlue = hex('#3c729c');
  const trim = hex('#e4e8ec');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + 0.35, hex('#9a968c'), slab, { topKind: KIND.FLAT });

  const spanU = m.box.w * 0.42;
  const cols = Math.max(3, Math.round(m.box.w / 8));
  for (let i = 0; i <= cols; i++) {
    const u = -spanU + (2 * spanU * i) / cols;
    for (const v of [-m.box.d * 0.34, m.box.d * 0.34]) {
      const [px, pz] = localPt(m, u, v);
      if (boxInsideRing(px, pz, 0.6, 0.6, m.box.a, m.ring, 0.1)) {
        S.box(px, pz, y0 + 0.35, y0 + 3.4, 0.32, 0.32, m.box.a, steel);
      }
    }
  }
  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(m.cx, m.cz, m.box.w * 0.94, m.box.d * 0.9, m.box.a, y0 + 3.4, 1.6, roofBlue, {
      flare: 0, over: 0.2, fascia: 0.18, fasciaCol: trim, hips: true,
    });
  });
}

function buildModernCampusBlock(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // Distinct colorful modern university / ministry / sports hall wings (ĐH Y Dược, Sở Công thương, Nhà thi đấu HBT, ĐH Huế)
  const palettes = [
    { wall: hex('#eee6d4'), accent: hex('#1e6b8a'), glass: hex('#426b82'), trim: hex('#f7f4ec') }, // teal civic
    { wall: hex('#f0e2c8'), accent: hex('#b44835'), glass: hex('#48687d'), trim: hex('#f7f2e6') }, // terracotta sports hall
    { wall: hex('#f2f4f7'), accent: hex('#16688c'), glass: hex('#44728a'), trim: hex('#dfe5ec') }, // ĐH Y Dược white/azure
    { wall: hex('#efe1be'), accent: hex('#8a4b38'), glass: hex('#49687c'), trim: hex('#f6efe0') }, // heritage gold-brick
  ];
  const p = palettes[variant % palettes.length];
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.MODERN;
  S.prism(m.ring, m.baseY, y0 + h, p.wall, shade(p.wall, 0.85), { topKind: KIND.FLAT, parapet: 0.65 });

  S.kind = KIND.PLAIN;
  const floorStep = h < 8 ? 3.2 : 3.7;
  for (const edge of m.edges) {
    if (edge.len < 4.5) continue;
    const mid: [number, number] = [edge.mid[0] + edge.out[0] * 0.04, edge.mid[1] + edge.out[1] * 0.04];
    for (let y = y0 + 0.8; y < y0 + h - 1.6; y += floorStep) {
      S.box(mid[0], mid[1], y + 0.4, y + Math.min(2.3, floorStep - 0.9), edge.len * 0.84, 0.06, edge.ang, p.glass);
      S.box(mid[0], mid[1], y - 0.12, y + 0.12, edge.len * 0.96, 0.1, edge.ang, p.trim);
    }
    S.box(mid[0], mid[1], y0 + h - 1.1, y0 + h - 0.15, edge.len * 0.98, 0.12, edge.ang, p.accent);
    const fins = Math.max(2, Math.round(edge.len / 4.2));
    for (let k = 0; k <= fins; k++) {
      const along = (edge.len * k) / fins;
      const fp: [number, number] = [edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.05, edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.05];
      S.box(fp[0], fp[1], y0 + 0.4, y0 + h - 0.15, 0.34, 0.1, edge.ang, p.trim);
    }
    if (edge.len > 10) {
      lights.warm.box(mid[0], mid[1], y0 + h - 0.9, y0 + h - 0.35, edge.len * 0.72, 0.05, edge.ang, [1, 1, 1]);
    }
  }
  if (h >= 14) {
    const pentRing = shrinkRing(m.ring, 0.56, m.cx, m.cz);
    S.prism(pentRing, y0 + h, y0 + h + 2.2, p.accent, hex('#8f959c'), { topKind: KIND.FLAT });
  }
}

function buildStadiumStand(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // Sân vận động Tự Do concrete tiered grandstands + perimeter arches + red/blue stadium banners
  const concrete = hex('#C8CCD0');
  const deckGrey = hex('#9EA5AC');
  const trim = hex('#F4F6F8');
  const crimsonSeat = hex('#B83232');
  const blueSeat = hex('#245694');
  const y0 = m.floorY;

  S.base = m.floorRise;
  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + h, concrete, deckGrey, { topKind: KIND.FLAT, parapet: 0.45 });

  // Perimeter structural buttress ribs & colored stadium banners
  for (const edge of m.edges) {
    if (edge.len < 4) continue;
    const bays = Math.max(2, Math.round(edge.len / 6.0));
    const bw = edge.len / bays;
    for (let k = 0; k <= bays; k++) {
      const along = k * bw;
      const px = edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.08;
      const pz = edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.08;
      S.box(px, pz, y0, y0 + h, 0.52, 0.16, edge.ang, trim);
    }
    const mid: [number, number] = [edge.mid[0] + edge.out[0] * 0.06, edge.mid[1] + edge.out[1] * 0.06];
    S.box(mid[0], mid[1], y0 + h - 1.1, y0 + h - 0.15, edge.len * 0.94, 0.12, edge.ang, variant === 1 ? crimsonSeat : blueSeat);
    if (edge.len > 16) {
      lights.cool.box(mid[0], mid[1], y0 + h - 0.85, y0 + h - 0.4, edge.len * 0.82, 0.06, edge.ang, [1, 1, 1]);
    }
  }

  // Khán đài A curved white-silver tubular steel canopy arching over the pitch side
  if (variant === 1) {
    const steelWhite = hex('#ECEFF1');
    const pylonGrey = hex('#C8D0D8');
    const roofBaseY = y0 + h;
    const canopySpan = Math.min(96, m.box.w * 0.92);
    const canopyDepth = Math.min(19.5, m.box.d * 0.92);
    const pitchDir = (931.4 - m.cx) * m.vx + (178.6 - m.cz) * m.vz >= 0 ? 1 : -1;

    for (let u = -canopySpan * 0.45; u <= canopySpan * 0.45 + 0.1; u += canopySpan * 0.15) {
      const [colX, colZ] = localPt(m, u, -pitchDir * canopyDepth * 0.22);
      S.box(colX, colZ, roofBaseY - 0.5, roofBaseY + 2.2, 0.65, 0.65, m.box.a, pylonGrey);
      const rearPt = localPt(m, u, -pitchDir * canopyDepth * 0.35);
      const frontPt = localPt(m, u, pitchDir * canopyDepth * 0.48);
      S.beam([rearPt[0], roofBaseY + 1.8, rearPt[1]], [frontPt[0], roofBaseY + 6.2, frontPt[1]], 0.32, 0.45, pylonGrey);
    }
    const chordSteps = 4;
    for (let s = 0; s < chordSteps; s++) {
      const f = (s + 0.5) / chordSteps;
      const vOff = pitchDir * (-canopyDepth * 0.35 + f * (canopyDepth * 0.88));
      const lift = Math.sin(f * Math.PI * 0.62) * 4.8 + 1.6;
      const [px, pz] = localPt(m, 0, vOff);
      S.box(px, pz, roofBaseY + lift, roofBaseY + lift + 0.45, canopySpan, canopyDepth * 0.24, m.box.a, steelWhite, {
        top: steelWhite,
        bottom: true,
      });
    }
    const [litX, litZ] = localPt(m, 0, pitchDir * canopyDepth * 0.34);
    lights.cool.box(litX, litZ, roofBaseY + 5.2, roofBaseY + 5.55, canopySpan * 0.86, 0.5, m.box.a, [1, 1, 1]);
  }
}

function buildAvdCivic(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // Trung tâm Hành chính công TP. Huế (An Vân Dương): granite podium #B8BDC2 + porcelain white #F8F9FA + azure glazing #3A6B88
  const granite = hex('#B8BDC2');
  const porcelain = hex('#F8F9FA');
  const glass = hex('#3A6B88');
  const trim = hex('#DCE2E8');
  const y0 = m.floorY;
  const podiumH = 4.6;

  S.base = m.floorRise;
  S.kind = KIND.PLAIN;
  S.prism(m.ring, m.baseY, y0 + podiumH, granite, porcelain, { topKind: KIND.FLAT });
  S.prism(m.ring, y0 + podiumH, y0 + h, porcelain, hex('#b0b8c0'), { topKind: KIND.FLAT, parapet: 0.7 });

  for (const edge of m.edges) {
    if (edge.len < 4.5) continue;
    const mid: [number, number] = [edge.mid[0] + edge.out[0] * 0.06, edge.mid[1] + edge.out[1] * 0.06];
    for (let y = y0 + podiumH + 0.6; y < y0 + h - 1.8; y += 3.6) {
      S.box(mid[0], mid[1], y + 0.35, y + 2.55, edge.len * 0.86, 0.08, edge.ang, glass);
      S.box(mid[0], mid[1], y - 0.15, y + 0.15, edge.len * 0.96, 0.22, edge.ang, porcelain);
    }
    const fins = Math.max(2, Math.round(edge.len / 4.5));
    for (let k = 0; k <= fins; k++) {
      const along = (edge.len * k) / fins;
      const fp: [number, number] = [edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.08, edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.08];
      S.box(fp[0], fp[1], y0 + podiumH, y0 + h, 0.32, 0.14, edge.ang, trim);
    }
    if (edge.len > 14) {
      lights.cool.box(mid[0], mid[1], y0 + h - 0.9, y0 + h - 0.45, edge.len * 0.82, 0.06, edge.ang, [1, 1, 1]);
    }
  }

  // Ceremonial roof lantern & flagpole on main H-wing center when inside ring
  if (variant === 0 && boxInsideRing(m.cx, m.cz, 12, 12, m.box.a, m.ring, 0.3)) {
    S.box(m.cx, m.cz, y0 + h, y0 + h + 2.8, 11.5, 11.5, m.box.a, glass, { top: porcelain });
    S.cyl(m.cx, m.cz, y0 + h + 2.8, y0 + h + 9.2, 0.12, 0.06, 6, trim);
    S.box(m.cx + 0.75, m.cz, y0 + h + 7.6, y0 + h + 8.9, 1.5, 0.06, 0, hex('#d42428'));
  }
}

function buildMusicAcademy(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // Học viện Âm nhạc Huế (01 Lê Lợi): ivory stucco #F2EFE9 + warm acoustic wood fins #6F4E37 + slate grey Huế roof #4A4E54
  const ivory = hex('#F2EFE9');
  const wood = hex('#6F4E37');
  const slate = hex('#4A4E54');
  const glass = hex('#3b5568');
  const trim = hex('#FAF8F2');
  const gold = hex('#DFB856');
  const y0 = m.floorY;
  const eaveH = Math.max(8.5, h - 3.6);

  drawBasePlinth(S, m, 0.75, hex('#bdb5a6'), hex('#e2dcd0'), KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.75, y0 + eaveH, ivory, shade(slate, 0.88), { topKind: KIND.TILE, parapet: 0.55 });

  S.kind = KIND.PLAIN;
  for (const edge of m.edges) {
    if (edge.len < 4) continue;
    const bays = Math.max(2, Math.round(edge.len / 2.8));
    const bw = edge.len / bays;
    for (let k = 0; k <= bays; k++) {
      const along = k * bw;
      const fp: [number, number] = [edge.p[0] + edge.tan[0] * along + edge.out[0] * 0.08, edge.p[1] + edge.tan[1] * along + edge.out[1] * 0.08];
      S.box(fp[0], fp[1], y0 + 3.6, y0 + eaveH, 0.22, 0.24, edge.ang, wood);
    }
    const mid: [number, number] = [edge.mid[0] + edge.out[0] * 0.04, edge.mid[1] + edge.out[1] * 0.04];
    S.box(mid[0], mid[1], y0 + 4.2, y0 + eaveH - 0.8, edge.len * 0.84, 0.08, edge.ang, glass);
    S.box(mid[0], mid[1], y0 + eaveH - 0.3, y0 + eaveH + 0.1, edge.len * 0.98, 0.14, edge.ang, trim);
    if (edge.len > 10) {
      lights.gold.box(mid[0], mid[1], y0 + eaveH - 0.5, y0 + eaveH - 0.15, edge.len * 0.78, 0.06, edge.ang, [1, 1, 1]);
    }
  }

  if (variant === 0) {
    // Concert Hall rotunda stepped cylindrical drum & slate-grey dome
    const rad = Math.min(m.box.w, m.box.d) * 0.42;
    S.cyl(m.cx, m.cz, y0 + eaveH, y0 + eaveH + 2.2, rad * 0.92, rad * 0.84, 16, ivory);
    S.cyl(m.cx, m.cz, y0 + eaveH + 2.2, y0 + h + 1.8, rad * 0.86, rad * 0.22, 16, slate);
    S.cyl(m.cx, m.cz, y0 + h + 1.8, y0 + h + 3.2, 0.35, 0.08, 8, gold);
  } else {
    placeSafeWingHips(S, m, y0 + eaveH, 3.2, slate, trim, 0.3);
  }
}

function buildTuHieuHall(S: Buf, lights: LightCollector, m: RingMetrics, h: number) {
  // Chùa Từ Hiếu monastic halls: weathered mossy stone #78756E & dark terracotta tile #5C4B3B
  const mossy = hex('#78756E');
  const wall = hex('#888276');
  const darkTile = hex('#5C4B3B');
  const trim = hex('#ABA494');
  const wood = hex('#4B3728');
  const y0 = m.floorY;
  const eaveH = Math.max(3.2, h - 2.6);

  drawBasePlinth(S, m, 0.55, mossy, trim, KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.TIMBER;
  S.prism(m.ring, y0 + 0.55, y0 + eaveH, wall, shade(darkTile, 0.85), { topKind: KIND.TILE });

  drawEdgeColonadeDetails(S, m, y0 + 0.55, y0 + eaveH, {
    bayWidth: 3.6,
    pilasterCol: wood,
    shutterCol: wood,
    trimCol: trim,
    floors: 1,
    arcadeH: Math.max(2.6, eaveH - 0.6),
    floodLight: lights.warm,
  });

  placeSafeWingHips(S, m, y0 + eaveH, 2.5, darkTile, trim, 0.3);
}

function buildMarketHall(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // Traditional Huế market halls (Chợ An Cựu, Bến Ngự, Vỹ Dạ, Phú Bình, Trường An) with vibrant awnings & clerestory pitched roof
  const wall = hex('#F3DE9D');
  const trim = hex('#FAF3E2');
  const awnings = [hex('#1C6D58'), hex('#B83A2E'), hex('#1A5B96')];
  const roofs = [hex('#B44D36'), hex('#2F5F82'), hex('#9A4432')];
  const awning = awnings[variant % awnings.length];
  const roof = roofs[variant % roofs.length];
  const y0 = m.floorY;
  const eaveH = Math.max(4.8, h - 2.6);
  const rectness = m.area / Math.max(1, m.box.w * m.box.d);

  drawBasePlinth(S, m, 0.5, hex('#BFB49E'), trim, KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.COLONIAL;
  S.prism(m.ring, y0 + 0.5, y0 + eaveH, wall, rectness < 0.78 ? hex('#d2cec4') : shade(roof, 0.86), {
    topKind: rectness < 0.78 ? KIND.FLAT : KIND.TILE,
  });

  drawEdgeColonadeDetails(S, m, y0 + 0.5, y0 + eaveH, {
    bayWidth: 3.8,
    pilasterCol: trim,
    shutterCol: hex('#374942'),
    trimCol: trim,
    awningCol: awning,
    floors: Math.max(1, Math.round((eaveH - 0.5) / 3.8)),
    arcadeH: Math.min(3.8, eaveH - 0.6),
    floodLight: lights.warm,
  });

  placeSafeWingHips(S, m, y0 + eaveH, 2.5, roof, trim, 0.35);

  // Raised ventilated market clerestory ridge lantern wholly above main roof eave/ridge
  if (boxInsideRing(m.cx, m.cz, m.box.w * 0.45, m.box.d * 0.35, m.box.a, m.ring, 0.3)) {
    const clW = Math.min(26, m.box.w * 0.42);
    const clD = Math.min(10, m.box.d * 0.32);
    S.kind = KIND.PLAIN;
    S.box(m.cx, m.cz, y0 + eaveH + 1.4, y0 + eaveH + 2.85, clW, clD, m.box.a, trim);
    S.kind = KIND.TILE;
    S.hip(m.cx, m.cz, clW + 1.0, clD + 1.0, m.box.a, y0 + eaveH + 2.85, 1.4, roof, {
      flare: 0.16, over: 0.3, fascia: 0.14, fasciaCol: trim, ridgeCol: hex('#ecd27c'), hips: true,
    });
  }
}

function buildMuseumPavilion(S: Buf, lights: LightCollector, m: RingMetrics, h: number, variant = 0) {
  // Bảo tàng Hồ Chí Minh (0) & Tàng Thư Lâu (1)
  const wall = variant === 1 ? hex('#EAD18C') : hex('#F2EAD7');
  const trim = hex('#FAF5E8');
  const pilaster = variant === 1 ? hex('#8A3228') : hex('#9E4232');
  const roof = variant === 1 ? hex('#4B525A') : hex('#984230');
  const gold = hex('#E7C45A');
  const y0 = m.floorY;
  const eaveH = Math.max(4.5, h - 3.0);
  const rectness = m.area / Math.max(1, m.box.w * m.box.d);

  drawBasePlinth(S, m, 0.75, hex('#C4B9A2'), trim, KIND.FLAT);
  S.base = m.floorRise;
  S.kind = KIND.CIVIC;
  S.prism(m.ring, y0 + 0.75, y0 + eaveH, wall, rectness < 0.78 ? hex('#d2cec4') : shade(roof, 0.85), {
    topKind: rectness < 0.78 ? KIND.FLAT : KIND.TILE,
  });

  drawEdgeColonadeDetails(S, m, y0 + 0.75, y0 + eaveH, {
    bayWidth: 4.0,
    pilasterCol: pilaster,
    shutterCol: hex('#3A2920'),
    trimCol: trim,
    floors: Math.max(1, Math.round((eaveH - 0.7) / 3.8)),
    arcadeH: Math.min(3.8, eaveH - 0.7),
    floodLight: lights.gold,
  });

  placeSafeWingHips(S, m, y0 + eaveH, 2.2, roof, trim, 0.35);

  if (boxInsideRing(m.cx, m.cz, m.box.w * 0.56, m.box.d * 0.56, m.box.a, m.ring, 0.25)) {
    S.kind = KIND.PLAIN;
    S.box(m.cx, m.cz, y0 + eaveH + 1.2, y0 + eaveH + 2.55, m.box.w * 0.46, m.box.d * 0.46, m.box.a, wall);
    S.joined(() => {
      S.kind = KIND.TILE;
      S.hip(m.cx, m.cz, m.box.w * 0.52, m.box.d * 0.52, m.box.a, y0 + eaveH + 2.55, 2.0, shade(roof, 1.04), {
        flare: 0.38, over: 0.5, fascia: 0.2, fasciaCol: trim, ridgeCol: gold, hips: true,
      });
    });
  }
}

// ---------------- Tower variant palettes (8 vibrant Huế commercial/hotel styles) ----------------
const TOWER_PALETTES = [
  { podiumCol: hex('#d8cbb2'), glassCol: hex('#486a84'), pierCol: hex('#eee6d6'), mullionCol: hex('#aebbc7'), crownCol: hex('#2b323b'), accentCol: hex('#c99438'), glowColor: 'gold' as const },
  { podiumCol: hex('#c8c1b4'), glassCol: hex('#3f6e78'), pierCol: hex('#e2e6ea'), mullionCol: hex('#93a4ad'), crownCol: hex('#293840'), accentCol: hex('#1e7868'), glowColor: 'cool' as const },
  { podiumCol: hex('#dfc7a4'), glassCol: hex('#566c75'), pierCol: hex('#f2e8d4'), mullionCol: hex('#baa37c'), crownCol: hex('#4c392e'), accentCol: hex('#b84d35'), glowColor: 'warm' as const },
  { podiumCol: hex('#c4ccd4'), glassCol: hex('#3d5d82'), pierCol: hex('#e5eaf0'), mullionCol: hex('#9db0c2'), crownCol: hex('#222c38'), accentCol: hex('#185aa8'), glowColor: 'gold' as const },
  { podiumCol: hex('#e5d5b6'), glassCol: hex('#437074'), pierCol: hex('#f4ede0'), mullionCol: hex('#c8b48c'), crownCol: hex('#38464c'), accentCol: hex('#d4862e'), glowColor: 'warm' as const },
  { podiumCol: hex('#d6dce2'), glassCol: hex('#446484'), pierCol: hex('#f1f4f8'), mullionCol: hex('#a6b4c2'), crownCol: hex('#2b3848'), accentCol: hex('#b8343c'), glowColor: 'cool' as const },
  { podiumCol: hex('#d9ccb4'), glassCol: hex('#48726a'), pierCol: hex('#ede5d2'), mullionCol: hex('#a8b6ac'), crownCol: hex('#2e3d3a'), accentCol: hex('#2e845a'), glowColor: 'gold' as const },
  { podiumCol: hex('#e4cbb8'), glassCol: hex('#4e647a'), pierCol: hex('#f4e8dc'), mullionCol: hex('#c4a48e'), crownCol: hex('#48342e'), accentCol: hex('#c45e3c'), glowColor: 'warm' as const },
];

function buildOneCentral(S: Buf, lights: LightCollector, spec: CentralSpec, rawRing: number[][], group: THREE.Group) {
  const m = ringMetrics(rawRing);
  if (m.area < 20) return;

  const startVert = S.n;
  switch (spec.kind) {
    case 'morin': buildSaigonMorin(S, lights, m); break;
    case 'imperial': buildImperialHotel(S, lights, m); break;
    case 'indochine_palace': buildIndochinePalace(S, lights, m); break;
    case 'la_residence': buildLaResidence(S, lights, m); break;
    case 'silk_path': buildSilkPath(S, lights, m); break;
    case 'truong_tien_plaza': buildTruongTienPlaza(S, lights, m); break;
    case 'post_office': buildPostOffice(S, lights, m); break;
    case 'learning_center': buildLearningCenter(S, lights, m); break;
    case 'city_hall': buildCityHall(S, lights, m, group); break;
    case 'cultural_hall': buildCulturalHall(S, lights, m); break;
    case 'muong_thanh': buildMuongThanh(S, lights, m); break;
    case 'century_riverside': buildCenturyRiverside(S, lights, m); break;
    case 'huong_giang': buildHuongGiang(S, lights, m); break;
    case 'senna': buildSenna(S, lights, m); break;
    case 'midtown':
      drawCentralGlassTower(S, lights, m, 52.2, {
        ...TOWER_PALETTES[1],
        podiumH: 9.0,
        glowColor: 'cool',
      });
      break;
    case 'alba':
      drawCentralGlassTower(S, lights, m, 37.0, {
        ...TOWER_PALETTES[2],
        podiumH: 7.5,
        glowColor: 'warm',
      });
      break;
    case 'hospital_modern':
      buildHospitalModern(S, lights, m, spec.h || 26, spec.variant || 0);
      break;
    case 'hospital_colonial':
      buildHospitalColonial(S, lights, m, spec.h || 12);
      break;
    case 'song_platform': buildSongPlatform(S, lights, m); break;
    case 'thanh_uy':
      buildCivicColonialComplex(S, lights, m, hex('#ede0be'), hex('#924834'), 15.2, 19.0, 4);
      break;
    case 'city_library': buildCityLibrary(S, lights, m); break;
    case 'univ_intl':
      buildCivicColonialComplex(S, lights, m, hex('#ebd7a4'), hex('#944b36'), 11.2, 14.8, 3);
      break;
    case 'huecit':
      drawCentralGlassTower(S, lights, m, 18.2, {
        ...TOWER_PALETTES[3],
        podiumH: 5.5,
        beacon: false,
        glowColor: 'cool',
      });
      break;
    case 'youth_center':
      buildCivicColonialComplex(S, lights, m, hex('#f0e5c8'), hex('#964b35'), 9.0, 12.0, 2);
      break;
    case 'univ_modern':
      buildCivicColonialComplex(S, lights, m, hex('#E5C687'), hex('#943B2E'), (spec.h || 20) - 3.6, spec.h || 20, Math.max(3, Math.round(((spec.h || 20) - 4) / 3.8)));
      break;
    case 'pastoral_center':
      buildCivicColonialComplex(S, lights, m, hex('#efe7d4'), hex('#7d4938'), 19.8, 24.0, 5);
      break;
    case 'francis_xavier': buildFrancisXavierChurch(S, lights, m); break;
    case 'lieu_quan': buildLieuQuan(S, lights, m); break;
    case 'caodai_temple': buildCaodaiTemple(S, lights, m); break;
    case 'arena_dome': buildArenaDome(S, lights, m); break;
    case 'thuanhoa_civic': buildThuanHoaCivic(S, lights, m, spec.h || 20, spec.variant || 0); break;
    case 'petrol_station': buildPetrolStation(S, lights, m); break;
    case 'book_pavilion': buildBookPavilion(S, lights, m); break;
    case 'brand_cafe': buildBrandCafe(S, lights, m); break;
    case 'acb_bank': buildAcbBank(S, lights, m); break;
    case 'dien_may_xanh': buildDienMayXanh(S, lights, m); break;
    case 'pagoda_hall': buildPagodaHall(S, lights, m); break;
    case 'heritage_mansion': buildHeritageMansion(S, lights, m, spec.h || 12, spec.variant || 0); break;
    case 'hue_shophouse': buildHueShophouse(S, lights, m, spec.h || 11, spec.variant || 0); break;
    case 'school_colonial': buildSchoolColonial(S, lights, m, spec.h || 13, spec.variant || 0); break;
    case 'school_shed': buildSchoolShed(S, m); break;
    case 'modern_campus': buildModernCampusBlock(S, lights, m, spec.h || 18, spec.variant || 0); break;
    case 'stadium_stand': buildStadiumStand(S, lights, m, spec.h || 10, spec.variant || 0); break;
    case 'avd_civic': buildAvdCivic(S, lights, m, spec.h || 24, spec.variant || 0); break;
    case 'music_academy': buildMusicAcademy(S, lights, m, spec.h || 16, spec.variant || 0); break;
    case 'tu_hieu_hall': buildTuHieuHall(S, lights, m, spec.h || 7.5); break;
    case 'market_hall': buildMarketHall(S, lights, m, spec.h || 9.5, spec.variant || 0); break;
    case 'museum_pavilion': buildMuseumPavilion(S, lights, m, spec.h || 9.5, spec.variant || 0); break;
    case 'glass_tower': {
      const pal = TOWER_PALETTES[(spec.variant || 0) % TOWER_PALETTES.length];
      drawCentralGlassTower(S, lights, m, spec.h || 42, {
        ...pal,
        royalCrown: (spec.h || 42) >= 58,
      });
      break;
    }
  }

  // Flag landmark faces with warm evening floodlighting for riverside & prime central hotels/civic halls
  if (
    spec.kind === 'morin' ||
    spec.kind === 'imperial' ||
    spec.kind === 'indochine_palace' ||
    spec.kind === 'la_residence' ||
    spec.kind === 'silk_path' ||
    spec.kind === 'truong_tien_plaza' ||
    spec.kind === 'city_hall' ||
    spec.kind === 'cultural_hall' ||
    spec.kind === 'muong_thanh' ||
    spec.kind === 'century_riverside' ||
    spec.kind === 'huong_giang' ||
    spec.kind === 'caodai_temple' ||
    spec.kind === 'arena_dome' ||
    spec.kind === 'thuanhoa_civic' ||
    spec.kind === 'book_pavilion' ||
    spec.kind === 'pagoda_hall' ||
    spec.kind === 'stadium_stand' ||
    spec.kind === 'avd_civic' ||
    spec.kind === 'music_academy' ||
    spec.kind === 'market_hall' ||
    spec.kind === 'museum_pavilion'
  ) {
    for (let v = startVert; v < S.n; v++) S.knd[v] |= KIND_FLOOD;
  }
}

export function buildCentralBuildings(data: any, S: Buf, group: THREE.Group) {
  const lights = createLightCollector();
  const seen = new Set<string>();

  for (const rec of data.bld || []) {
    if (rec[2] === 2) continue; // never touch Citadel imperial buildings
    const ring = unflat(rec[0]);
    if (placeOwns(ring)) continue;
    const spec = matchCentralSpec(ring);
    if (!spec || seen.has(spec.id)) continue;
    seen.add(spec.id);
    const n0 = S.n;
    try {
      buildOneCentral(S, lights, spec, ring, group);
    } catch (err) {
      S.n = n0;
      console.warn(`central building ${spec.id} skipped:`, err);
    }
    S.kind = KIND.PLAIN;
    S.base = 0;
    S.mark = 0;
  }

  buildHaiBaTrungEntrance(S, lights, group);

  // BVTW Huế elevated glazed medical skybridges linking modern treatment towers
  {
    const frameWhite = hex('#F8F9FA');
    const medGlass = hex('#2A6F97');
    const bridges: { a: [number, number]; b: [number, number]; yOff: number }[] = [
      { a: [-126.3, 658.1], b: [-82.6, 716.2], yOff: 12.4 },
      { a: [-82.6, 716.2], b: [-112.0, 774.4], yOff: 11.2 },
      { a: [-112.0, 774.4], b: [-192.6, 818.2], yOff: 10.6 },
    ];
    for (const br of bridges) {
      const dx = br.b[0] - br.a[0], dz = br.b[1] - br.a[1];
      const span = Math.hypot(dx, dz);
      const mx = (br.a[0] + br.b[0]) * 0.5;
      const mz = (br.a[1] + br.b[1]) * 0.5;
      const ang = Math.atan2(dz, dx);
      const baseY = groundHeightAt(mx, mz);
      const yBot = baseY + br.yOff;
      const yTop = yBot + 3.2;

      S.base = baseY - LAND_Y;
      S.kind = KIND.PLAIN;
      S.box(mx, mz, yBot, yBot + 0.45, span * 0.68, 3.8, ang, frameWhite);
      S.box(mx, mz, yTop - 0.45, yTop, span * 0.68, 3.9, ang, frameWhite);
      S.box(mx, mz, yBot + 0.45, yTop - 0.45, span * 0.66, 3.5, ang, medGlass);
      lights.cool.box(mx, mz, yBot + 0.7, yTop - 0.7, span * 0.62, 3.54, ang, [1, 1, 1]);
    }
    S.kind = KIND.PLAIN;
    S.base = 0;

    S.base = 0;
  }

  const lightLayers: [Buf, number, number][] = [
    [lights.warm, 0xffd9a0, 0.95],
    [lights.gold, 0xffc466, 1.45],
    [lights.cool, 0xbfe2ff, 1.2],
    [lights.red, 0xff2b38, 2.0],
  ];
  for (const [buf, col, boost] of lightLayers) {
    if (!buf.n) continue;
    const mesh = new THREE.Mesh(buf.geometry(), lightMaterial(col, boost));
    mesh.renderOrder = 19;
    mesh.userData.landmark = 'central';
    group.add(mesh);
  }
}
