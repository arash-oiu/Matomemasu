import type { Emiten, IdxSector } from '../types';
import rawFullIdxEmitens from './idxEmitensFull.json';

export const IDX_SECTORS: IdxSector[] = [
  'Keuangan',
  'Energi',
  'Barang Baku',
  'Barang Konsumen Primer',
  'Barang Konsumen Non-Primer',
  'Infrastruktur',
  'Teknologi',
  'Properti & Real Estat',
  'Perindustrian',
  'Kesehatan',
  'Transportasi & Logistik',
];

export const IDX_GROUPS: string[] = [
  'BUMN',
  'Djarum Group',
  'Astra Group',
  'Salim Group',
  'Prajogo Pangestu',
  'Sinar Mas Group',
  'Boy Thohir / Adaro',
  'Bakrie Group',
  'Lippo Group',
  'MNC Group',
  'Triputra Group',
  'CT Corp',
  'Aguan / Agung Sedayu',
  'Independen / Swasta',
];

const CURATED_IDX_EMITENS: Emiten[] = [
  // KEUANGAN
  { ticker: 'BBCA', name: 'Bank Central Asia Tbk', sector: 'Keuangan', subsector: 'Bank', group: 'Djarum Group', board: 'Utama', lastPrice: 9850, prevClose: 9775, changePct: 0.77, priceSource: 'referensi' },
  { ticker: 'BBRI', name: 'Bank Rakyat Indonesia (Persero) Tbk', sector: 'Keuangan', subsector: 'Bank', group: 'BUMN', board: 'Utama', lastPrice: 4320, prevClose: 4280, changePct: 0.93, priceSource: 'referensi' },
  { ticker: 'BMRI', name: 'Bank Mandiri (Persero) Tbk', sector: 'Keuangan', subsector: 'Bank', group: 'BUMN', board: 'Utama', lastPrice: 6150, prevClose: 6100, changePct: 0.82, priceSource: 'referensi' },
  { ticker: 'BBNI', name: 'Bank Negara Indonesia (Persero) Tbk', sector: 'Keuangan', subsector: 'Bank', group: 'BUMN', board: 'Utama', lastPrice: 4860, prevClose: 4900, changePct: -0.82, priceSource: 'referensi' },
  { ticker: 'BRIS', name: 'Bank Syariah Indonesia Tbk', sector: 'Keuangan', subsector: 'Bank Syariah', group: 'BUMN', board: 'Utama', lastPrice: 2890, prevClose: 2840, changePct: 1.76, priceSource: 'referensi' },
  { ticker: 'BBTN', name: 'Bank Tabungan Negara (Persero) Tbk', sector: 'Keuangan', subsector: 'Bank', group: 'BUMN', board: 'Utama', lastPrice: 1245, prevClose: 1260, changePct: -1.19, priceSource: 'referensi' },
  { ticker: 'BNGA', name: 'Bank CIMB Niaga Tbk', sector: 'Keuangan', subsector: 'Bank', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1785, prevClose: 1775, changePct: 0.56, priceSource: 'referensi' },
  { ticker: 'NISP', name: 'Bank OCBC NISP Tbk', sector: 'Keuangan', subsector: 'Bank', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1340, prevClose: 1330, changePct: 0.75, priceSource: 'referensi' },
  { ticker: 'ARTO', name: 'Bank Jago Tbk', sector: 'Keuangan', subsector: 'Bank Digital', group: 'Independen / Swasta', board: 'Utama', lastPrice: 2460, prevClose: 2510, changePct: -1.99, priceSource: 'referensi' },
  { ticker: 'BBYB', name: 'Bank Neo Commerce Tbk', sector: 'Keuangan', subsector: 'Bank Digital', group: 'Independen / Swasta', board: 'Utama', lastPrice: 262, prevClose: 268, changePct: -2.24, priceSource: 'referensi' },
  { ticker: 'BFIN', name: 'BFI Finance Indonesia Tbk', sector: 'Keuangan', subsector: 'Pembiayaan', group: 'Boy Thohir / Adaro', board: 'Utama', lastPrice: 955, prevClose: 945, changePct: 1.06, priceSource: 'referensi' },
  { ticker: 'BBHI', name: 'Allo Bank Indonesia Tbk', sector: 'Keuangan', subsector: 'Bank Digital', group: 'CT Corp', board: 'Utama', lastPrice: 790, prevClose: 800, changePct: -1.25, priceSource: 'referensi' },

  // ENERGI
  { ticker: 'ADRO', name: 'Alamtri Resources Indonesia Tbk', sector: 'Energi', subsector: 'Batu Bara & Energi', group: 'Boy Thohir / Adaro', board: 'Utama', lastPrice: 2380, prevClose: 2320, changePct: 2.59, priceSource: 'referensi' },
  { ticker: 'AADI', name: 'Adaro Andalan Indonesia Tbk', sector: 'Energi', subsector: 'Batu Bara', group: 'Boy Thohir / Adaro', board: 'Utama', lastPrice: 7950, prevClose: 7825, changePct: 1.6, priceSource: 'referensi' },
  { ticker: 'ITMG', name: 'Indo Tambangraya Megah Tbk', sector: 'Energi', subsector: 'Batu Bara', group: 'Independen / Swasta', board: 'Utama', lastPrice: 25600, prevClose: 25450, changePct: 0.59, priceSource: 'referensi' },
  { ticker: 'PTBA', name: 'Bukit Asam Tbk', sector: 'Energi', subsector: 'Batu Bara', group: 'BUMN', board: 'Utama', lastPrice: 2740, prevClose: 2710, changePct: 1.11, priceSource: 'referensi' },
  { ticker: 'PGAS', name: 'Perusahaan Gas Negara Tbk', sector: 'Energi', subsector: 'Distribusi Gas', group: 'BUMN', board: 'Utama', lastPrice: 1585, prevClose: 1565, changePct: 1.28, priceSource: 'referensi' },
  { ticker: 'MEDC', name: 'Medco Energi Internasional Tbk', sector: 'Energi', subsector: 'Minyak & Gas', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1120, prevClose: 1135, changePct: -1.32, priceSource: 'referensi' },
  { ticker: 'AKRA', name: 'AKR Corporindo Tbk', sector: 'Energi', subsector: 'Distribusi BBM & Kimia', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1295, prevClose: 1280, changePct: 1.17, priceSource: 'referensi' },
  { ticker: 'BUMI', name: 'Bumi Resources Tbk', sector: 'Energi', subsector: 'Batu Bara', group: 'Bakrie Group', board: 'Utama', lastPrice: 128, prevClose: 125, changePct: 2.4, priceSource: 'referensi' },
  { ticker: 'CUAN', name: 'Petrindo Jaya Kreasi Tbk', sector: 'Energi', subsector: 'Pertambangan', group: 'Prajogo Pangestu', board: 'Utama', lastPrice: 9125, prevClose: 8875, changePct: 2.82, priceSource: 'referensi' },
  { ticker: 'PTRO', name: 'Petrosea Tbk', sector: 'Energi', subsector: 'Jasa Pertambangan', group: 'Prajogo Pangestu', board: 'Utama', lastPrice: 3180, prevClose: 3120, changePct: 1.92, priceSource: 'referensi' },
  { ticker: 'DSSA', name: 'Dian Swastatika Sentosa Tbk', sector: 'Energi', subsector: 'Batu Bara & Listrik', group: 'Sinar Mas Group', board: 'Utama', lastPrice: 41200, prevClose: 40850, changePct: 0.86, priceSource: 'referensi' },
  { ticker: 'HRUM', name: 'Harum Energy Tbk', sector: 'Energi', subsector: 'Batu Bara & Nikel', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1090, prevClose: 1105, changePct: -1.36, priceSource: 'referensi' },

  // BARANG BAKU (BASIC MATERIALS)
  { ticker: 'AMMN', name: 'Amman Mineral Internasional Tbk', sector: 'Barang Baku', subsector: 'Tembaga & Emas', group: 'Salim Group', board: 'Utama', lastPrice: 8650, prevClose: 8500, changePct: 1.76, priceSource: 'referensi' },
  { ticker: 'TPIA', name: 'Chandra Asri Pacific Tbk', sector: 'Barang Baku', subsector: 'Petrokimia', group: 'Prajogo Pangestu', board: 'Utama', lastPrice: 7450, prevClose: 7375, changePct: 1.02, priceSource: 'referensi' },
  { ticker: 'BRPT', name: 'Barito Pacific Tbk', sector: 'Barang Baku', subsector: 'Petrokimia & Energi', group: 'Prajogo Pangestu', board: 'Utama', lastPrice: 935, prevClose: 920, changePct: 1.63, priceSource: 'referensi' },
  { ticker: 'ANTM', name: 'Aneka Tambang Tbk', sector: 'Barang Baku', subsector: 'Emas & Nikel', group: 'BUMN', board: 'Utama', lastPrice: 1580, prevClose: 1545, changePct: 2.27, priceSource: 'referensi' },
  { ticker: 'INCO', name: 'Vale Indonesia Tbk', sector: 'Barang Baku', subsector: 'Nikel', group: 'BUMN', board: 'Utama', lastPrice: 3560, prevClose: 3610, changePct: -1.39, priceSource: 'referensi' },
  { ticker: 'MDKA', name: 'Merdeka Copper Gold Tbk', sector: 'Barang Baku', subsector: 'Emas & Tembaga', group: 'Boy Thohir / Adaro', board: 'Utama', lastPrice: 1845, prevClose: 1810, changePct: 1.93, priceSource: 'referensi' },
  { ticker: 'MBMA', name: 'Merdeka Battery Materials Tbk', sector: 'Barang Baku', subsector: 'Nikel & Baterai', group: 'Boy Thohir / Adaro', board: 'Utama', lastPrice: 468, prevClose: 474, changePct: -1.27, priceSource: 'referensi' },
  { ticker: 'BRMS', name: 'Bumi Resources Minerals Tbk', sector: 'Barang Baku', subsector: 'Emas & Mineral', group: 'Bakrie Group', board: 'Utama', lastPrice: 392, prevClose: 384, changePct: 2.08, priceSource: 'referensi' },
  { ticker: 'INKP', name: 'Indah Kiat Pulp & Paper Tbk', sector: 'Barang Baku', subsector: 'Kertas & Pulp', group: 'Sinar Mas Group', board: 'Utama', lastPrice: 6850, prevClose: 6900, changePct: -0.72, priceSource: 'referensi' },
  { ticker: 'SMGR', name: 'Semen Indonesia (Persero) Tbk', sector: 'Barang Baku', subsector: 'Semen', group: 'BUMN', board: 'Utama', lastPrice: 3120, prevClose: 3160, changePct: -1.27, priceSource: 'referensi' },
  { ticker: 'INTP', name: 'Indocement Tunggal Prakarsa Tbk', sector: 'Barang Baku', subsector: 'Semen', group: 'Independen / Swasta', board: 'Utama', lastPrice: 6575, prevClose: 6625, changePct: -0.75, priceSource: 'referensi' },

  // INFRASTRUKTUR
  { ticker: 'TLKM', name: 'Telkom Indonesia (Persero) Tbk', sector: 'Infrastruktur', subsector: 'Telekomunikasi', group: 'BUMN', board: 'Utama', lastPrice: 2780, prevClose: 2740, changePct: 1.46, priceSource: 'referensi' },
  { ticker: 'ISAT', name: 'Indosat Tbk', sector: 'Infrastruktur', subsector: 'Telekomunikasi', group: 'Independen / Swasta', board: 'Utama', lastPrice: 2340, prevClose: 2310, changePct: 1.3, priceSource: 'referensi' },
  { ticker: 'EXCL', name: 'XL Axiata Tbk', sector: 'Infrastruktur', subsector: 'Telekomunikasi', group: 'Sinar Mas Group', board: 'Utama', lastPrice: 2260, prevClose: 2240, changePct: 0.89, priceSource: 'referensi' },
  { ticker: 'TOWR', name: 'Sarana Menara Nusantara Tbk', sector: 'Infrastruktur', subsector: 'Menara Telekomunikasi', group: 'Djarum Group', board: 'Utama', lastPrice: 715, prevClose: 720, changePct: -0.69, priceSource: 'referensi' },
  { ticker: 'BREN', name: 'Barito Renewables Energy Tbk', sector: 'Infrastruktur', subsector: 'Energi Terbarukan', group: 'Prajogo Pangestu', board: 'Utama', lastPrice: 8250, prevClose: 8075, changePct: 2.17, priceSource: 'referensi' },
  { ticker: 'JSMR', name: 'Jasa Marga (Persero) Tbk', sector: 'Infrastruktur', subsector: 'Jalan Tol', group: 'BUMN', board: 'Utama', lastPrice: 4480, prevClose: 4450, changePct: 0.67, priceSource: 'referensi' },

  // PERINDUSTRIAN
  { ticker: 'ASII', name: 'Astra International Tbk', sector: 'Perindustrian', subsector: 'Konglomerasi & Otomotif', group: 'Astra Group', board: 'Utama', lastPrice: 5125, prevClose: 5050, changePct: 1.49, priceSource: 'referensi' },
  { ticker: 'UNTR', name: 'United Tractors Tbk', sector: 'Perindustrian', subsector: 'Alat Berat & Tambang', group: 'Astra Group', board: 'Utama', lastPrice: 26350, prevClose: 26100, changePct: 0.96, priceSource: 'referensi' },
  { ticker: 'AUTO', name: 'Astra Otoparts Tbk', sector: 'Perindustrian', subsector: 'Komponen Otomotif', group: 'Astra Group', board: 'Utama', lastPrice: 2240, prevClose: 2220, changePct: 0.9, priceSource: 'referensi' },
  { ticker: 'ASSA', name: 'Adi Sarana Armada Tbk', sector: 'Perindustrian', subsector: 'Logistik & Rental', group: 'Triputra Group', board: 'Utama', lastPrice: 715, prevClose: 705, changePct: 1.42, priceSource: 'referensi' },

  // BARANG KONSUMEN PRIMER
  { ticker: 'ICBP', name: 'Indofood CBP Sukses Makmur Tbk', sector: 'Barang Konsumen Primer', subsector: 'Makanan & Minuman', group: 'Salim Group', board: 'Utama', lastPrice: 11450, prevClose: 11325, changePct: 1.1, priceSource: 'referensi' },
  { ticker: 'INDF', name: 'Indofood Sukses Makmur Tbk', sector: 'Barang Konsumen Primer', subsector: 'Makanan & Minuman', group: 'Salim Group', board: 'Utama', lastPrice: 7625, prevClose: 7575, changePct: 0.66, priceSource: 'referensi' },
  { ticker: 'AMRT', name: 'Sumber Alfaria Trijaya Tbk', sector: 'Barang Konsumen Primer', subsector: 'Ritel Minimarket', group: 'Independen / Swasta', board: 'Utama', lastPrice: 2860, prevClose: 2820, changePct: 1.42, priceSource: 'referensi' },
  { ticker: 'MYOR', name: 'Mayora Indah Tbk', sector: 'Barang Konsumen Primer', subsector: 'Makanan & Minuman', group: 'Independen / Swasta', board: 'Utama', lastPrice: 2580, prevClose: 2600, changePct: -0.77, priceSource: 'referensi' },
  { ticker: 'UNVR', name: 'Unilever Indonesia Tbk', sector: 'Barang Konsumen Primer', subsector: 'Produk Rumah Tangga', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1790, prevClose: 1815, changePct: -1.38, priceSource: 'referensi' },
  { ticker: 'CPIN', name: 'Charoen Pokphand Indonesia Tbk', sector: 'Barang Konsumen Primer', subsector: 'Poultry', group: 'Independen / Swasta', board: 'Utama', lastPrice: 4870, prevClose: 4820, changePct: 1.04, priceSource: 'referensi' },
  { ticker: 'JPFA', name: 'Japfa Comfeed Indonesia Tbk', sector: 'Barang Konsumen Primer', subsector: 'Poultry', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1945, prevClose: 1915, changePct: 1.57, priceSource: 'referensi' },
  { ticker: 'TAPG', name: 'Triputra Agro Persada Tbk', sector: 'Barang Konsumen Primer', subsector: 'Perkebunan Sawit', group: 'Triputra Group', board: 'Utama', lastPrice: 835, prevClose: 820, changePct: 1.83, priceSource: 'referensi' },
  { ticker: 'CMRY', name: 'Cisarua Mountain Dairy Tbk', sector: 'Barang Konsumen Primer', subsector: 'Makanan & Minuman', group: 'Independen / Swasta', board: 'Utama', lastPrice: 5150, prevClose: 5100, changePct: 0.98, priceSource: 'referensi' },

  // BARANG KONSUMEN NON-PRIMER
  { ticker: 'MAPI', name: 'Mitra Adiperkasa Tbk', sector: 'Barang Konsumen Non-Primer', subsector: 'Ritel Gaya Hidup', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1420, prevClose: 1395, changePct: 1.79, priceSource: 'referensi' },
  { ticker: 'ACES', name: 'Aspirasi Hidup Indonesia Tbk', sector: 'Barang Konsumen Non-Primer', subsector: 'Ritel Rumah Tangga', group: 'Independen / Swasta', board: 'Utama', lastPrice: 785, prevClose: 790, changePct: -0.63, priceSource: 'referensi' },
  { ticker: 'ERAA', name: 'Erajaya Swasembada Tbk', sector: 'Barang Konsumen Non-Primer', subsector: 'Ritel Elektronik', group: 'Independen / Swasta', board: 'Utama', lastPrice: 416, prevClose: 412, changePct: 0.97, priceSource: 'referensi' },
  { ticker: 'MNCN', name: 'Media Nusantara Citra Tbk', sector: 'Barang Konsumen Non-Primer', subsector: 'Media & Penyiaran', group: 'MNC Group', board: 'Utama', lastPrice: 312, prevClose: 316, changePct: -1.27, priceSource: 'referensi' },
  { ticker: 'DRMA', name: 'Dharma Polimetal Tbk', sector: 'Barang Konsumen Non-Primer', subsector: 'Komponen Otomotif', group: 'Triputra Group', board: 'Utama', lastPrice: 970, prevClose: 955, changePct: 1.57, priceSource: 'referensi' },

  // TEKNOLOGI
  { ticker: 'GOTO', name: 'GoTo Gojek Tokopedia Tbk', sector: 'Teknologi', subsector: 'E-Commerce & On-Demand', group: 'Independen / Swasta', board: 'Utama', lastPrice: 82, prevClose: 80, changePct: 2.5, priceSource: 'referensi' },
  { ticker: 'BUKA', name: 'Bukalapak.com Tbk', sector: 'Teknologi', subsector: 'E-Commerce', group: 'Independen / Swasta', board: 'Utama', lastPrice: 126, prevClose: 127, changePct: -0.79, priceSource: 'referensi' },
  { ticker: 'BELI', name: 'Global Digital Niaga Tbk', sector: 'Teknologi', subsector: 'Omnichannel E-Commerce', group: 'Djarum Group', board: 'Utama', lastPrice: 452, prevClose: 452, changePct: 0, priceSource: 'referensi' },
  { ticker: 'DCII', name: 'DCI Indonesia Tbk', sector: 'Teknologi', subsector: 'Pusat Data', group: 'Salim Group', board: 'Pengembangan', lastPrice: 44200, prevClose: 43800, changePct: 0.91, priceSource: 'referensi' },
  { ticker: 'EMTK', name: 'Elang Mahkota Teknologi Tbk', sector: 'Teknologi', subsector: 'Teknologi & Media', group: 'Independen / Swasta', board: 'Utama', lastPrice: 545, prevClose: 535, changePct: 1.87, priceSource: 'referensi' },

  // PROPERTI & REAL ESTAT
  { ticker: 'PANI', name: 'Pantai Indah Kapuk Dua Tbk', sector: 'Properti & Real Estat', subsector: 'Pengembang Properti', group: 'Aguan / Agung Sedayu', board: 'Utama', lastPrice: 14250, prevClose: 13950, changePct: 2.15, priceSource: 'referensi' },
  { ticker: 'BSDE', name: 'Bumi Serpong Damai Tbk', sector: 'Properti & Real Estat', subsector: 'Pengembang Properti', group: 'Sinar Mas Group', board: 'Utama', lastPrice: 975, prevClose: 965, changePct: 1.04, priceSource: 'referensi' },
  { ticker: 'CTRA', name: 'Ciputra Development Tbk', sector: 'Properti & Real Estat', subsector: 'Pengembang Properti', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1020, prevClose: 1005, changePct: 1.49, priceSource: 'referensi' },
  { ticker: 'PWON', name: 'Pakuwon Jati Tbk', sector: 'Properti & Real Estat', subsector: 'Pengembang & Mal', group: 'Independen / Swasta', board: 'Utama', lastPrice: 418, prevClose: 414, changePct: 0.97, priceSource: 'referensi' },
  { ticker: 'SMRA', name: 'Summarecon Agung Tbk', sector: 'Properti & Real Estat', subsector: 'Pengembang Properti', group: 'Independen / Swasta', board: 'Utama', lastPrice: 515, prevClose: 520, changePct: -0.96, priceSource: 'referensi' },
  { ticker: 'LPKR', name: 'Lippo Karawaci Tbk', sector: 'Properti & Real Estat', subsector: 'Pengembang Properti', group: 'Lippo Group', board: 'Utama', lastPrice: 104, prevClose: 105, changePct: -0.95, priceSource: 'referensi' },

  // KESEHATAN
  { ticker: 'KLBF', name: 'Kalbe Farma Tbk', sector: 'Kesehatan', subsector: 'Farmasi', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1385, prevClose: 1370, changePct: 1.09, priceSource: 'referensi' },
  { ticker: 'SILO', name: 'Siloam International Hospitals Tbk', sector: 'Kesehatan', subsector: 'Rumah Sakit', group: 'Lippo Group', board: 'Utama', lastPrice: 2940, prevClose: 2910, changePct: 1.03, priceSource: 'referensi' },
  { ticker: 'MIKA', name: 'Mitra Keluarga Karyasehat Tbk', sector: 'Kesehatan', subsector: 'Rumah Sakit', group: 'Independen / Swasta', board: 'Utama', lastPrice: 2560, prevClose: 2580, changePct: -0.78, priceSource: 'referensi' },
  { ticker: 'HEAL', name: 'Medikaloka Hermina Tbk', sector: 'Kesehatan', subsector: 'Rumah Sakit', group: 'Astra Group', board: 'Utama', lastPrice: 1475, prevClose: 1460, changePct: 1.03, priceSource: 'referensi' },

  // TRANSPORTASI & LOGISTIK
  { ticker: 'BIRD', name: 'Blue Bird Tbk', sector: 'Transportasi & Logistik', subsector: 'Transportasi Darat', group: 'Independen / Swasta', board: 'Utama', lastPrice: 1625, prevClose: 1610, changePct: 0.93, priceSource: 'referensi' },
  { ticker: 'SMDR', name: 'Samudera Indonesia Tbk', sector: 'Transportasi & Logistik', subsector: 'Pelayaran', group: 'Independen / Swasta', board: 'Utama', lastPrice: 304, prevClose: 300, changePct: 1.33, priceSource: 'referensi' },
  { ticker: 'TMAS', name: 'Temas Tbk', sector: 'Transportasi & Logistik', subsector: 'Pelayaran', group: 'Independen / Swasta', board: 'Utama', lastPrice: 152, prevClose: 150, changePct: 1.33, priceSource: 'referensi' },
];

function buildInitialIdxEmitens(): Emiten[] {
  const fullList = rawFullIdxEmitens as Emiten[];
  const merged = new Map<string, Emiten>();

  for (const item of fullList) {
    merged.set(item.ticker, item);
  }

  // Keep curated flagship subsector & conglomerate group metadata while preferring fresh reference prices
  for (const curated of CURATED_IDX_EMITENS) {
    const liveEntry = merged.get(curated.ticker);
    if (liveEntry) {
      merged.set(curated.ticker, {
        ...curated,
        lastPrice: liveEntry.lastPrice > 0 ? liveEntry.lastPrice : curated.lastPrice,
        prevClose: liveEntry.prevClose > 0 ? liveEntry.prevClose : curated.prevClose,
        changePct: liveEntry.changePct,
        marketCap: liveEntry.marketCap,
      });
    } else {
      merged.set(curated.ticker, curated);
    }
  }

  return Array.from(merged.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
}

export const INITIAL_IDX_EMITENS: Emiten[] = buildInitialIdxEmitens();
