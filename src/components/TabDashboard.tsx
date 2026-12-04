import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Bell,
  Calendar,
  CalendarClock,
  Coins,
  LayoutGrid,
  MapPin,
  ReceiptText,
  Users,
} from 'lucide-react';
import { WILAYAH_KABUPATEN } from '../data/wilayah';
import {
  AutoReportScheduleConfig,
  Donatur,
  LembagaConfig,
  PageSizeOption,
  ReportTypeKey,
  SaveReportSettingsPayload,
  SendAdminGroupReportPayload,
  StatusAktif,
  ToastMessage,
  TransaksiDonasi,
} from '../types';
import {
  buildMonthSequence,
  extractIsoDateFromDateStr,
  extractYearMonthFromDateStr,
  formatBulanLabel,
  formatBulanShortLabel,
  formatRupiah,
  formatTanggalIndo,
  getAdjacentYearMonth,
  getCurrentYearMonth,
  getTodayIsoDate,
  normalizeMinatGrup,
  normalizeStatusGrup,
  normalizeWA,
} from '../utils/formatters';
import { DashboardReportBundle, formatNowIndoStamp } from '../utils/dashboardGraphic';
import {
  REPORT_TYPE_MAP,
  ReportTemplateContext,
  renderReportTemplate,
  resolveReportTemplates,
} from '../utils/reportTemplates';
import { DashboardCharts } from './DashboardCharts';
import { DashboardReportActions } from './DashboardReportActions';
import { DashboardReportCenter } from './DashboardReportCenter';
import { PaginationBar, slicePaginated } from './PaginationBar';

interface TabDashboardProps {
  config: LembagaConfig;
  donaturList: Donatur[];
  transaksiList: TransaksiDonasi[];
  isLoading: boolean;
  onOpenMutasi: (subView: 'mutasi' | 'donatur') => void;
  onSendAdminGroupReport: (
    payload: SendAdminGroupReportPayload
  ) => Promise<{ ok: boolean; message: string; imageUrl?: string; scheduled?: boolean }>;
  onSaveReportSettings: (payload: SaveReportSettingsPayload) => Promise<boolean>;
  onRunAutoReportNow: (
    overrideConfig?: Partial<AutoReportScheduleConfig>
  ) => Promise<{ ok: boolean; message: string }>;
  onNotify?: (type: ToastMessage['type'], title: string, description?: string) => void;
}

type DashboardSectionView = 'grafik' | 'komitmen' | 'wilayah' | 'semua';
type SummaryTab = 'pulau' | 'provinsi' | 'kabupaten';
type SummarySortField =
  | 'label'
  | 'activeCount'
  | 'potensiBulanRp'
  | 'lunasBulanIni'
  | 'validBulanRp'
  | 'validSemuaRp';

const COMMITMENT_TIERS = [
  5_000,
  10_000,
  20_000,
  25_000,
  50_000,
  100_000,
  150_000,
  200_000,
  250_000,
  300_000,
  500_000,
  1_000_000,
] as const;

function buildDonorPersonKey(t: TransaksiDonasi): { key: string; isInsidentil: boolean } {
  const isInsidentil = t.jenisDonatur === 'Umum' || t.idDonatur === 'UMUM';
  const wa = normalizeWA(t.noWa) || String(t.noWa || '').replace(/\D/g, '');
  if (!isInsidentil) {
    if (t.idDonatur && t.idDonatur !== '-') {
      return { key: `tetap:id:${t.idDonatur}`, isInsidentil: false };
    }
    if (wa) {
      return { key: `tetap:wa:${wa}`, isInsidentil: false };
    }
    return {
      key: `tetap:nama:${(t.namaDonatur || t.idTransaksi).trim().toLowerCase()}`,
      isInsidentil: false,
    };
  }
  if (wa) {
    return { key: `insidentil:wa:${wa}`, isInsidentil: true };
  }
  const cleanName = (t.namaDonatur || '').trim().toLowerCase();
  if (cleanName && cleanName !== 'hamba allah') {
    return { key: `insidentil:nama:${cleanName}`, isInsidentil: true };
  }
  return { key: `insidentil:trx:${t.idTransaksi}`, isInsidentil: true };
}

export const TabDashboard: React.FC<TabDashboardProps> = ({
  config,
  donaturList,
  transaksiList,
  isLoading,
  onOpenMutasi,
  onSendAdminGroupReport,
  onSaveReportSettings,
  onRunAutoReportNow,
  onNotify,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYearMonth());
  const [activeView, setActiveView] = useState<DashboardSectionView>('grafik');
  const [donorSummaryScope, setDonorSummaryScope] = useState<'bulan' | 'semua'>('bulan');
  const [tierStatusFilter, setTierStatusFilter] = useState<'Aktif' | 'Semua' | StatusAktif>(
    'Aktif'
  );
  const [summaryTab, setSummaryTab] = useState<SummaryTab>('pulau');
  const [summarySortField, setSummarySortField] = useState<SummarySortField>('validBulanRp');
  const [summarySortDir, setSummarySortDir] = useState<'asc' | 'desc'>('desc');
  const [summaryPage, setSummaryPage] = useState(1);
  const [summaryPageSize, setSummaryPageSize] = useState<PageSizeOption>(10);
  const [reportCenterOpen, setReportCenterOpen] = useState(false);
  const [reportCenterTab, setReportCenterTab] = useState<'send' | 'auto' | 'templates'>('send');
  const [reportCenterType, setReportCenterType] = useState<ReportTypeKey>('ringkasan_utama');

  const brandName = config.namaLembaga || 'DAIKITA — Dakwah Pelosok';
  const savedReportTemplates = useMemo(
    () => resolveReportTemplates(config.reportTemplates),
    [config.reportTemplates]
  );
  const autoCfg = config.autoReportConfig;
  const autoScheduleLabel = autoCfg
    ? `${String(autoCfg.hour ?? 21).padStart(2, '0')}:${String(autoCfg.minute ?? 0).padStart(2, '0')}`
    : '21:00';

  const monthTransaksi = useMemo(
    () => transaksiList.filter((t) => t.bulanTagihan === selectedMonth),
    [transaksiList, selectedMonth]
  );

  const wilayahByKabName = useMemo(() => {
    const map = new Map<string, (typeof WILAYAH_KABUPATEN)[number]>();
    WILAYAH_KABUPATEN.forEach((w) => {
      map.set(w.kab.toLowerCase(), w);
      map.set(w.kabId, w);
    });
    return map;
  }, []);

  const resolveDonorWilayah = (d: Donatur) => {
    const matched =
      (d.kabId ? wilayahByKabName.get(d.kabId) : undefined) ||
      (d.domisili ? wilayahByKabName.get(d.domisili.toLowerCase()) : undefined);
    return {
      kabId: d.kabId || matched?.kabId || '',
      kab: d.domisili || matched?.kab || '',
      provinsi: d.provinsi || matched?.prov || '',
      pulau: d.pulau || matched?.pulau || '',
    };
  };

  // ===== Rekap Keseluruhan (Seluruh Periode) =====
  const overallMetrics = useMemo(() => {
    const allValid = transaksiList.filter((t) => t.statusVerifikasi === 'Valid');
    const allPending = transaksiList.filter((t) => t.statusVerifikasi === 'Pending');

    let totalValidRp = 0;
    let totalKomitmenValidRp = 0;
    let totalDonasiUmumValidRp = 0;
    let totalInsidentilValidRp = 0;

    const uniqueTetapSet = new Set<string>();
    const uniqueInsidentilSet = new Set<string>();

    allValid.forEach((t) => {
      const { key, isInsidentil } = buildDonorPersonKey(t);
      totalValidRp += t.nominalTransfer;
      if (isInsidentil) {
        totalInsidentilValidRp += t.nominalTransfer;
        uniqueInsidentilSet.add(key);
      } else {
        const extra = Math.max(0, t.donasiLainnya || 0);
        const base =
          t.nominalKomitmen > 0 ? t.nominalKomitmen : Math.max(0, t.nominalTransfer - extra);
        totalKomitmenValidRp += base;
        totalDonasiUmumValidRp += extra;
        uniqueTetapSet.add(key);
      }
    });

    const activeDonors = donaturList.filter((d) => d.statusAktif === 'Aktif');
    const activeCount = activeDonors.length;
    const nonAktifCount = donaturList.length - activeCount;
    const potensiPerBulanRp = activeDonors.reduce((sum, d) => sum + (d.nominalKomitmen || 0), 0);
    const rataRataKomitmenRp = activeCount > 0 ? Math.round(potensiPerBulanRp / activeCount) : 0;

    const grupMinatCount = donaturList.filter(
      (d) => normalizeMinatGrup(d.minatGrupWa) === 'Ya'
    ).length;
    const grupJoinedCount = donaturList.filter(
      (d) => normalizeStatusGrup(d.statusGrupWa) === 'Sudah Bergabung'
    ).length;
    const lakiCount = donaturList.filter((d) => d.jenisKelamin === 'Laki-laki').length;
    const perempuanCount = donaturList.filter((d) => d.jenisKelamin === 'Perempuan').length;

    return {
      totalValidRp,
      totalKomitmenValidRp,
      totalDonasiUmumValidRp,
      totalInsidentilValidRp,
      validCount: allValid.length,
      pendingCount: allPending.length,
      totalDonatur: donaturList.length,
      activeCount,
      nonAktifCount,
      lakiCount,
      perempuanCount,
      potensiPerBulanRp,
      rataRataKomitmenRp,
      grupMinatCount,
      grupJoinedCount,
      uniqueTetapAllCount: uniqueTetapSet.size,
      uniqueInsidentilAllCount: uniqueInsidentilSet.size,
      uniquePeopleAllCount: uniqueTetapSet.size + uniqueInsidentilSet.size,
    };
  }, [transaksiList, donaturList]);

  // ===== Rekap Bulan Terpilih =====
  const monthlyMetrics = useMemo(() => {
    const validMonthTrx = monthTransaksi.filter((t) => t.statusVerifikasi === 'Valid');
    const pendingMonthTrx = monthTransaksi.filter((t) => t.statusVerifikasi === 'Pending');

    let totalValidRp = 0;
    let totalKomitmenValidRp = 0;
    let totalDonasiUmumValidRp = 0;
    let totalInsidentilValidRp = 0;

    const uniqueTetapMonthSet = new Set<string>();
    const uniqueInsidentilMonthSet = new Set<string>();

    validMonthTrx.forEach((t) => {
      const { key, isInsidentil } = buildDonorPersonKey(t);
      totalValidRp += t.nominalTransfer;
      if (isInsidentil) {
        totalInsidentilValidRp += t.nominalTransfer;
        uniqueInsidentilMonthSet.add(key);
      } else {
        const extra = Math.max(0, t.donasiLainnya || 0);
        const base =
          t.nominalKomitmen > 0 ? t.nominalKomitmen : Math.max(0, t.nominalTransfer - extra);
        totalKomitmenValidRp += base;
        totalDonasiUmumValidRp += extra;
        uniqueTetapMonthSet.add(key);
      }
    });

    const totalPendingRp = pendingMonthTrx.reduce((sum, t) => sum + t.nominalTransfer, 0);

    const validIdSet = new Set(
      validMonthTrx
        .filter((t) => t.jenisDonatur !== 'Umum' && t.idDonatur !== 'UMUM')
        .map((t) => t.idDonatur)
        .filter((id) => id && id !== '-')
    );
    const validWaSet = new Set(
      validMonthTrx
        .filter((t) => t.jenisDonatur !== 'Umum' && t.idDonatur !== 'UMUM')
        .map((t) => normalizeWA(t.noWa) || t.noWa)
        .filter(Boolean)
    );

    const activeDonors = donaturList.filter((d) => d.statusAktif === 'Aktif');
    const lunasActiveCount = activeDonors.filter((d) => {
      const wa = normalizeWA(d.noWa) || d.noWa;
      return validIdSet.has(d.idDonatur) || (wa && validWaSet.has(wa));
    }).length;
    const donaturBaruBulanIni = donaturList.filter(
      (d) => extractYearMonthFromDateStr(d.tanggalDaftar) === selectedMonth
    ).length;
    const compliancePct =
      activeDonors.length > 0
        ? Math.round((lunasActiveCount / activeDonors.length) * 1000) / 10
        : 0;

    return {
      totalValidRp,
      totalKomitmenValidRp,
      totalDonasiUmumValidRp,
      totalInsidentilValidRp,
      validCount: validMonthTrx.length,
      totalPendingRp,
      pendingCount: pendingMonthTrx.length,
      activeCount: activeDonors.length,
      lunasActiveCount,
      donaturBaruBulanIni,
      compliancePct,
      uniqueTetapMonthCount: uniqueTetapMonthSet.size,
      uniqueInsidentilMonthCount: uniqueInsidentilMonthSet.size,
      uniqueDonorsMonthCount: uniqueTetapMonthSet.size + uniqueInsidentilMonthSet.size,
    };
  }, [monthTransaksi, donaturList, selectedMonth]);

  // ===== Rekap Komitmen Donasi Berdasarkan Nominal (5rb - 1jt + Nominal Lainnya) =====
  const commitmentBreakdown = useMemo(() => {
    const scopedDonors = donaturList.filter((d) => {
      if (tierStatusFilter === 'Semua') return true;
      return d.statusAktif === tierStatusFilter;
    });

    const tierSet = new Set<number>(COMMITMENT_TIERS);
    const tierCountMap = new Map<number, number>();
    COMMITMENT_TIERS.forEach((t) => tierCountMap.set(t, 0));

    const otherMap = new Map<number, number>();
    let otherCount = 0;
    let otherTotalRp = 0;

    scopedDonors.forEach((d) => {
      const nom = Math.round(d.nominalKomitmen || 0);
      if (tierSet.has(nom)) {
        tierCountMap.set(nom, (tierCountMap.get(nom) || 0) + 1);
      } else {
        otherCount += 1;
        otherTotalRp += nom;
        otherMap.set(nom, (otherMap.get(nom) || 0) + 1);
      }
    });

    const totalDonors = scopedDonors.length;
    const totalPotensiRp = scopedDonors.reduce((s, d) => s + (d.nominalKomitmen || 0), 0);

    const standardRows = COMMITMENT_TIERS.map((nominal) => {
      const count = tierCountMap.get(nominal) || 0;
      const subtotalRp = count * nominal;
      const pct = totalDonors > 0 ? Math.round((count / totalDonors) * 1000) / 10 : 0;
      return {
        key: String(nominal),
        label: formatRupiah(nominal),
        nominal,
        count,
        subtotalRp,
        pct,
        isOther: false,
        otherDetails: [] as { nominal: number; count: number }[],
      };
    });

    const otherDetails = Array.from(otherMap.entries())
      .map(([nominal, count]) => ({ nominal, count }))
      .sort((a, b) => a.nominal - b.nominal);

    const otherRow = {
      key: 'lainnya',
      label: 'Nominal Lainnya',
      nominal: 0,
      count: otherCount,
      subtotalRp: otherTotalRp,
      pct: totalDonors > 0 ? Math.round((otherCount / totalDonors) * 1000) / 10 : 0,
      isOther: true,
      otherDetails,
    };

    const allRows = [...standardRows, otherRow];
    const maxCount = Math.max(1, ...allRows.map((r) => r.count));

    return {
      rows: allRows,
      totalDonors,
      totalPotensiRp,
      maxCount,
    };
  }, [donaturList, tierStatusFilter]);

  // ===== Rekap Berdasarkan Wilayah (Pulau / Provinsi / Kabupaten — O(N+M)) =====
  const summaryRows = useMemo(() => {
    const getCategoryKey = (d: Donatur): string => {
      const w = resolveDonorWilayah(d);
      switch (summaryTab) {
        case 'pulau':
          return w.pulau || 'Belum Diisi';
        case 'provinsi':
          return w.provinsi || 'Belum Diisi';
        case 'kabupaten':
          return w.kab || 'Belum Diisi';
      }
    };

    const validMonthRoutine = monthTransaksi.filter(
      (t) => t.statusVerifikasi === 'Valid' && t.jenisDonatur !== 'Umum' && t.idDonatur !== 'UMUM'
    );
    const validMonthIds = new Set(
      validMonthRoutine.map((t) => t.idDonatur).filter((id) => id && id !== '-')
    );
    const validMonthWas = new Set(
      validMonthRoutine.map((t) => normalizeWA(t.noWa) || t.noWa).filter(Boolean)
    );

    interface RegionBucket {
      label: string;
      subtitle: string;
      activeCount: number;
      totalDonatur: number;
      potensiBulanRp: number;
      lunasBulanIni: number;
      validBulanRp: number;
      validSemuaRp: number;
    }

    const buckets = new Map<string, RegionBucket>();
    const donorIdToRegion = new Map<string, string>();
    const donorWaToRegion = new Map<string, string>();

    donaturList.forEach((d) => {
      const label = getCategoryKey(d);
      let bucket = buckets.get(label);
      if (!bucket) {
        let subtitle = '';
        const w = resolveDonorWilayah(d);
        if (summaryTab === 'kabupaten' && w.provinsi) {
          subtitle = `${w.provinsi}${w.pulau ? ` · ${w.pulau}` : ''}`;
        } else if (summaryTab === 'provinsi' && w.pulau) {
          subtitle = `Pulau ${w.pulau}`;
        }
        bucket = {
          label,
          subtitle,
          activeCount: 0,
          totalDonatur: 0,
          potensiBulanRp: 0,
          lunasBulanIni: 0,
          validBulanRp: 0,
          validSemuaRp: 0,
        };
        buckets.set(label, bucket);
      }

      bucket.totalDonatur += 1;
      const wa = normalizeWA(d.noWa) || d.noWa;
      if (d.idDonatur && d.idDonatur !== '-') donorIdToRegion.set(d.idDonatur, label);
      if (wa) donorWaToRegion.set(wa, label);

      if (d.statusAktif === 'Aktif') {
        bucket.activeCount += 1;
        bucket.potensiBulanRp += d.nominalKomitmen || 0;
        if (validMonthIds.has(d.idDonatur) || (wa && validMonthWas.has(wa))) {
          bucket.lunasBulanIni += 1;
        }
      }
    });

    transaksiList.forEach((t) => {
      if (t.statusVerifikasi !== 'Valid') return;
      if (t.jenisDonatur === 'Umum' || t.idDonatur === 'UMUM') return;
      const wa = normalizeWA(t.noWa) || t.noWa;
      const regionLabel =
        (t.idDonatur && t.idDonatur !== '-' ? donorIdToRegion.get(t.idDonatur) : undefined) ||
        (wa ? donorWaToRegion.get(wa) : undefined);
      if (!regionLabel) return;
      const bucket = buckets.get(regionLabel);
      if (!bucket) return;
      bucket.validSemuaRp += t.nominalTransfer;
      if (t.bulanTagihan === selectedMonth) {
        bucket.validBulanRp += t.nominalTransfer;
      }
    });

    const rows = Array.from(buckets.values());
    const dir = summarySortDir === 'asc' ? 1 : -1;
    return rows.sort((a, b) => {
      let cmp = 0;
      switch (summarySortField) {
        case 'label':
          cmp = a.label.localeCompare(b.label, 'id');
          break;
        case 'activeCount':
          cmp = a.activeCount - b.activeCount;
          break;
        case 'potensiBulanRp':
          cmp = a.potensiBulanRp - b.potensiBulanRp;
          break;
        case 'lunasBulanIni':
          cmp = a.lunasBulanIni - b.lunasBulanIni;
          break;
        case 'validBulanRp':
          cmp = a.validBulanRp - b.validBulanRp;
          break;
        case 'validSemuaRp':
          cmp = a.validSemuaRp - b.validSemuaRp;
          break;
      }
      if (cmp === 0) return a.label.localeCompare(b.label, 'id');
      return cmp * dir;
    });
  }, [
    summaryTab,
    donaturList,
    monthTransaksi,
    transaksiList,
    selectedMonth,
    summarySortField,
    summarySortDir,
  ]);

  useEffect(() => {
    setSummaryPage(1);
  }, [summaryTab, selectedMonth, summarySortField, summarySortDir, summaryPageSize]);

  const paginatedSummaryRows = useMemo(
    () => slicePaginated(summaryRows, summaryPage, summaryPageSize),
    [summaryRows, summaryPage, summaryPageSize]
  );

  const handleSummarySortHeader = (field: SummarySortField) => {
    if (summarySortField === field) {
      setSummarySortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSummarySortField(field);
      setSummarySortDir(field === 'label' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (active: boolean, dir: 'asc' | 'desc') => {
    if (!active) return <ArrowUpDown className="h-3.5 w-3.5 opacity-60 shrink-0" />;
    return dir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 shrink-0" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 shrink-0" />
    );
  };

  // ==================== BUILDERS NOTIFIKASI GRUP ADMIN & GRAFIK ====================
  const monthLabel = formatBulanLabel(selectedMonth);

  const buildKomitmenReport = (): DashboardReportBundle => {
    const title = `Rekap Komitmen Donasi Berdasarkan Nominal (Status: ${tierStatusFilter})`;
    const nonZeroRows = commitmentBreakdown.rows.filter((r) => r.count > 0);
    const lines = [
      `*[${brandName}] ${title}*`,
      `Dicetak: ${formatNowIndoStamp()}`,
      '',
      `• Total Donatur (${tierStatusFilter}): *${commitmentBreakdown.totalDonors} donatur*`,
      `• Total Potensi / Bulan: *${formatRupiah(commitmentBreakdown.totalPotensiRp)}*`,
      '',
      `*Rincian per Nominal Komitmen:*`,
      ...commitmentBreakdown.rows.map((r) => {
        const extraDetail =
          r.isOther && r.otherDetails.length > 0
            ? ` [${r.otherDetails.map((d) => `${formatRupiah(d.nominal)}:${d.count}`).join(', ')}]`
            : '';
        return `- ${r.label}: *${r.count} donatur* (${r.pct.toFixed(1)}%) · ${formatRupiah(r.subtotalRp)}/bln${extraDetail}`;
      }),
    ];

    const chartRows = nonZeroRows.length > 0 ? nonZeroRows : commitmentBreakdown.rows;

    return {
      title,
      fileName: `Rekap_Komitmen_Nominal_${tierStatusFilter}_${selectedMonth}`,
      messageText: lines.join('\n'),
      graphicSpec: {
        kind: 'horizontalBars',
        brandName,
        title,
        subtitle: 'Sebaran jumlah donatur tetap dan potensi dana bulanan dari Rp 5.000 s.d. Rp 1.000.000 & Nominal Lainnya',
        filterBadge: `Filter Status: ${tierStatusFilter} · Total ${commitmentBreakdown.totalDonors} donatur`,
        kpis: [
          {
            label: `Total Donatur (${tierStatusFilter})`,
            value: `${commitmentBreakdown.totalDonors} donatur`,
            accent: 'emerald',
          },
          {
            label: 'Total Potensi / Bulan',
            value: formatRupiah(commitmentBreakdown.totalPotensiRp),
            accent: 'teal',
          },
          {
            label: 'Rata-rata / Donatur',
            value: formatRupiah(
              commitmentBreakdown.totalDonors > 0
                ? Math.round(commitmentBreakdown.totalPotensiRp / commitmentBreakdown.totalDonors)
                : 0
            ),
            accent: 'sky',
          },
        ],
        sectionHeading: `Distribusi Nominal Komitmen (Status: ${tierStatusFilter})`,
        items: chartRows.map((r) => ({
          label: r.label,
          sublabel:
            r.isOther && r.otherDetails.length > 0
              ? r.otherDetails
                  .slice(0, 4)
                  .map((d) => `${formatRupiah(d.nominal)} (${d.count})`)
                  .join(' · ')
              : undefined,
          value: r.count,
          valueText: `${r.count} donatur (${r.pct.toFixed(1)}%)`,
          secondaryText: `${formatRupiah(r.subtotalRp)} / bln`,
          color: r.isOther ? '#0EA5E9' : '#10B981',
        })),
        footerNote: `Filter aktif: Status ${tierStatusFilter} · Total Potensi ${formatRupiah(commitmentBreakdown.totalPotensiRp)}/bln`,
      },
    };
  };

  const buildWilayahReport = (): DashboardReportBundle => {
    const tabLabel =
      summaryTab === 'pulau'
        ? 'Pulau'
        : summaryTab === 'provinsi'
        ? 'Provinsi'
        : 'Kabupaten / Kota';
    const sortLabels: Record<SummarySortField, string> = {
      label: 'Nama Wilayah',
      activeCount: 'Donatur Aktif',
      potensiBulanRp: 'Potensi / Bulan',
      lunasBulanIni: 'Lunas Bulan Ini',
      validBulanRp: 'Valid Bulan Ini',
      validSemuaRp: 'Total Valid Keseluruhan',
    };
    const title = `Sebaran Wilayah Donatur Tetap — ${tabLabel} (${monthLabel})`;
    const topRows = summaryRows.slice(0, 14);
    const totalAktifWilayah = summaryRows.reduce((s, r) => s + r.activeCount, 0);
    const totalPotensiWilayah = summaryRows.reduce((s, r) => s + r.potensiBulanRp, 0);
    const totalValidBulanWilayah = summaryRows.reduce((s, r) => s + r.validBulanRp, 0);

    const lines = [
      `*[${brandName}] ${title}*`,
      `Urutan: ${sortLabels[summarySortField]} (${summarySortDir === 'desc' ? 'Tertinggi' : 'Terendah'}) · Dicetak: ${formatNowIndoStamp()}`,
      '',
      `• Total Cakupan: *${summaryRows.length} ${tabLabel.toLowerCase()}* · ${totalAktifWilayah} donatur aktif`,
      `• Total Potensi / Bln: ${formatRupiah(totalPotensiWilayah)} · Valid ${monthLabel}: *${formatRupiah(totalValidBulanWilayah)}*`,
      '',
      `*Rincian (${Math.min(18, summaryRows.length)} dari ${summaryRows.length} ${tabLabel.toLowerCase()}):*`,
      ...summaryRows.slice(0, 18).map(
        (r, i) =>
          `${i + 1}. *${r.label}*: ${r.activeCount}/${r.totalDonatur} aktif · Lunas ${r.lunasBulanIni} · Valid Bln Ini *${formatRupiah(r.validBulanRp)}* · Total Valid ${formatRupiah(r.validSemuaRp)}`
      ),
    ];

    const metricForBar = (r: (typeof summaryRows)[number]) => {
      switch (summarySortField) {
        case 'activeCount':
          return r.activeCount;
        case 'potensiBulanRp':
          return r.potensiBulanRp;
        case 'lunasBulanIni':
          return r.lunasBulanIni;
        case 'validSemuaRp':
          return r.validSemuaRp;
        default:
          return r.validBulanRp > 0 ? r.validBulanRp : r.potensiBulanRp || r.activeCount;
      }
    };

    return {
      title,
      fileName: `Sebaran_Wilayah_${summaryTab}_${selectedMonth}`,
      messageText: lines.join('\n'),
      graphicSpec: {
        kind: 'horizontalBars',
        brandName,
        title,
        subtitle: `Distribusi donatur aktif, kepatuhan lunas, dan dana valid berdasarkan ${tabLabel.toLowerCase()}`,
        filterBadge: `Pengelompokan: ${tabLabel} · Urut: ${sortLabels[summarySortField]} · ${monthLabel}`,
        kpis: [
          {
            label: `Total ${tabLabel}`,
            value: `${summaryRows.length}`,
            accent: 'slate',
          },
          {
            label: 'Donatur Aktif',
            value: `${totalAktifWilayah} donatur`,
            accent: 'emerald',
          },
          {
            label: `Valid (${formatBulanShortLabel(selectedMonth)})`,
            value: formatRupiah(totalValidBulanWilayah),
            accent: 'teal',
          },
          {
            label: 'Potensi / Bulan',
            value: formatRupiah(totalPotensiWilayah),
            accent: 'sky',
          },
        ],
        sectionHeading: `Top ${Math.min(14, summaryRows.length)} ${tabLabel} (Urutan: ${sortLabels[summarySortField]})`,
        items: topRows.map((r, i) => ({
          label: `${i + 1}. ${r.label}`,
          sublabel: `${r.activeCount}/${r.totalDonatur} aktif · Lunas ${r.lunasBulanIni}${r.subtitle ? ` · ${r.subtitle}` : ''}`,
          value: metricForBar(r),
          valueText: `${formatRupiah(r.validBulanRp)} (bln ini)`,
          secondaryText: `Total ${formatRupiah(r.validSemuaRp)} · Potensi ${formatRupiah(r.potensiBulanRp)}`,
          color: '#0D9488',
        })),
        emptyText: 'Belum ada data sebaran wilayah.',
        footerNote: `Filter aktif: ${tabLabel} · Urut ${sortLabels[summarySortField]} · Periode ${monthLabel}`,
      },
    };
  };

  const buildExecutiveAllReport = (scopeTitle?: string): DashboardReportBundle => {
    const startYm = getAdjacentYearMonth(selectedMonth, -5);
    const sixMonths = buildMonthSequence(startYm, 6);

    // Mini 6-month growth & finance series for the executive 4-panel poster
    const undatedCount = donaturList.filter((d) => !extractYearMonthFromDateStr(d.tanggalDaftar)).length;
    let runningCum = undatedCount;
    donaturList.forEach((d) => {
      const ym = extractYearMonthFromDateStr(d.tanggalDaftar);
      if (ym && ym < startYm) runningCum += 1;
    });

    const growthPoints = sixMonths.map((ym) => {
      const baru = donaturList.filter((d) => extractYearMonthFromDateStr(d.tanggalDaftar) === ym).length;
      runningCum += baru;
      return {
        shortLabel: formatBulanShortLabel(ym),
        fullLabel: formatBulanLabel(ym),
        donaturBaru: baru,
        kumulatifTotal: runningCum,
      };
    });

    const financePoints = sixMonths.map((ym) => {
      const mTrx = transaksiList.filter((t) => t.bulanTagihan === ym);
      let validRp = 0;
      let pendingRp = 0;
      let tambahanRp = 0;
      mTrx.forEach((t) => {
        if (t.statusVerifikasi === 'Valid') {
          validRp += t.nominalTransfer;
          if (t.jenisDonatur === 'Umum' || t.idDonatur === 'UMUM') {
            tambahanRp += t.nominalTransfer;
          } else {
            tambahanRp += Math.max(0, t.donasiLainnya || 0);
          }
        } else if (t.statusVerifikasi === 'Pending') {
          pendingRp += t.nominalTransfer;
        }
      });
      const komitmenRp = donaturList
        .filter((d) => {
          const rym = extractYearMonthFromDateStr(d.tanggalDaftar);
          return (!rym || rym <= ym) && d.statusAktif === 'Aktif';
        })
        .reduce((s, d) => s + (d.nominalKomitmen || 0), 0);

      return {
        shortLabel: formatBulanShortLabel(ym),
        fullLabel: formatBulanLabel(ym),
        komitmenAktifRp: komitmenRp,
        danaValidRp: validRp,
        danaPendingRp: pendingRp,
        danaTambahanValidRp: tambahanRp,
        isSelected: ym === selectedMonth,
      };
    });

    const topNominal = [...commitmentBreakdown.rows]
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const topWilayah = summaryRows.slice(0, 5);

    const wilayahLabel =
      summaryTab === 'pulau' ? 'Pulau' : summaryTab === 'provinsi' ? 'Provinsi' : 'Kab/Kota';
    const title = scopeTitle || `Rekap Lengkap Dashboard — ${monthLabel}`;

    const lines = [
      `*[${brandName}] ${title}*`,
      `Dicetak: ${formatNowIndoStamp()}`,
      '',
      `*A. Ringkasan Periode ${monthLabel}:*`,
      `• Potensi Dana / Bulan: *${formatRupiah(overallMetrics.potensiPerBulanRp)}*`,
      `• Donatur Tetap Aktif: *${overallMetrics.activeCount}/${overallMetrics.totalDonatur}* (+${monthlyMetrics.donaturBaruBulanIni} baru bulan ini)`,
      `• Donasi Masuk Valid: *${formatRupiah(monthlyMetrics.totalValidRp)}* (${monthlyMetrics.validCount} trx)`,
      `  ↳ Tetap: ${formatRupiah(monthlyMetrics.totalKomitmenValidRp)} · Umum & Insidentil: ${formatRupiah(monthlyMetrics.totalDonasiUmumValidRp + monthlyMetrics.totalInsidentilValidRp)}`,
      ...(monthlyMetrics.pendingCount > 0
        ? [`• Menunggu Verifikasi: ${formatRupiah(monthlyMetrics.totalPendingRp)} (${monthlyMetrics.pendingCount} trx)`]
        : []),
      `• Orang Berdonasi: *${monthlyMetrics.uniqueDonorsMonthCount} orang* (${monthlyMetrics.uniqueTetapMonthCount} Tetap · ${monthlyMetrics.uniqueInsidentilMonthCount} Insidentil · Kepatuhan ${monthlyMetrics.compliancePct.toFixed(1)}%)`,
      '',
      `*B. Akumulasi Seluruh Periode:*`,
      `• Total Valid Keseluruhan: *${formatRupiah(overallMetrics.totalValidRp)}* (${overallMetrics.validCount} trx)`,
      `• Total Orang Berdonasi: *${overallMetrics.uniquePeopleAllCount} orang* (${overallMetrics.uniqueTetapAllCount} Tetap · ${overallMetrics.uniqueInsidentilAllCount} Insidentil)`,
      `• Gender: Laki-laki ${overallMetrics.lakiCount} · Perempuan ${overallMetrics.perempuanCount} · Grup WA ${overallMetrics.grupJoinedCount}/${overallMetrics.grupMinatCount}`,
      '',
      `*C. Top Komitmen Nominal (${tierStatusFilter}):*`,
      ...(topNominal.length > 0
        ? topNominal.map(
            (r) => `- ${r.label}: ${r.count} donatur (${formatRupiah(r.subtotalRp)}/bln)`
          )
        : ['- Belum ada data']),
      '',
      `*D. Top Sebaran Wilayah (${wilayahLabel}):*`,
      ...(topWilayah.length > 0
        ? topWilayah.map(
            (r, i) =>
              `${i + 1}. ${r.label}: ${r.activeCount} aktif · Valid Bln Ini ${formatRupiah(r.validBulanRp)}`
          )
        : ['- Belum ada data']),
    ];

    return {
      title,
      fileName: `Rekap_Lengkap_Dashboard_${selectedMonth}`,
      messageText: lines.join('\n'),
      graphicSpec: {
        kind: 'executiveAll',
        brandName,
        title,
        subtitle: `Ringkasan eksekutif pertumbuhan donatur, arus dana 6 bulan, top komitmen nominal, dan sebaran wilayah`,
        filterBadge: `Periode: ${monthLabel} · Status Nominal: ${tierStatusFilter} · Wilayah: ${wilayahLabel}`,
        kpis: [
          {
            label: 'Potensi / Bulan',
            value: formatRupiah(overallMetrics.potensiPerBulanRp),
            sublabel: `${overallMetrics.activeCount}/${overallMetrics.totalDonatur} aktif`,
            accent: 'teal',
          },
          {
            label: `Valid (${formatBulanShortLabel(selectedMonth)})`,
            value: formatRupiah(monthlyMetrics.totalValidRp),
            sublabel: `${monthlyMetrics.uniqueDonorsMonthCount} org · ${monthlyMetrics.compliancePct.toFixed(1)}%`,
            accent: 'emerald',
          },
          {
            label: 'Akumulasi Valid',
            value: formatRupiah(overallMetrics.totalValidRp),
            sublabel: `${overallMetrics.validCount} trx · ${overallMetrics.uniquePeopleAllCount} org`,
            accent: 'sky',
          },
          {
            label: 'Donatur & Grup WA',
            value: `+${monthlyMetrics.donaturBaruBulanIni} baru`,
            sublabel: `Grup ${overallMetrics.grupJoinedCount}/${overallMetrics.grupMinatCount}`,
            accent: 'slate',
          },
        ],
        growthTitle: 'Pertambahan 6 Bln',
        growthPoints,
        financeTitle: 'Arus Dana 6 Bln',
        financePoints,
        topNominalTitle: `Top Komitmen Nominal (${tierStatusFilter})`,
        topNominalItems: topNominal.map((r) => ({
          label: r.label,
          value: r.count,
          valueText: `${r.count} donatur`,
          secondaryText: `${formatRupiah(r.subtotalRp)}/bln`,
          color: r.isOther ? '#0EA5E9' : '#10B981',
        })),
        topWilayahTitle: `Top Sebaran ${wilayahLabel} (${formatBulanShortLabel(selectedMonth)})`,
        topWilayahItems: topWilayah.map((r) => ({
          label: r.label,
          sublabel: `${r.activeCount} aktif · Lunas ${r.lunasBulanIni}`,
          value: r.validBulanRp > 0 ? r.validBulanRp : r.potensiBulanRp || r.activeCount,
          valueText: formatRupiah(r.validBulanRp),
          secondaryText: `Total ${formatRupiah(r.validSemuaRp)}`,
          color: '#0D9488',
        })),
        footerNote: `Rekap lengkap periode ${monthLabel} · Status ${tierStatusFilter} · Wilayah ${wilayahLabel}`,
      },
    };
  };

  const todayIso = getTodayIsoDate();

  const todayStats = useMemo(() => {
    let danaValidHariIni = 0;
    let trxHariIni = 0;
    transaksiList.forEach((t) => {
      if (t.statusVerifikasi !== 'Valid') return;
      const confDate = extractIsoDateFromDateStr(t.waktuInput) || extractIsoDateFromDateStr(t.tanggalTransfer);
      if (confDate === todayIso) {
        danaValidHariIni += t.nominalTransfer;
        trxHariIni += 1;
      }
    });
    let donaturBaruHariIni = 0;
    donaturList.forEach((d) => {
      if (extractIsoDateFromDateStr(d.tanggalDaftar) === todayIso) {
        donaturBaruHariIni += 1;
      }
    });
    return { danaValidHariIni, trxHariIni, donaturBaruHariIni };
  }, [transaksiList, donaturList, todayIso]);

  const baseTemplateContext = useMemo<ReportTemplateContext>(() => {
    return {
      lembaga: brandName,
      judul: REPORT_TYPE_MAP.ringkasan_utama.defaultTitle,
      periode: monthLabel,
      tanggalHariIni: formatTanggalIndo(todayIso),
      waktuCetak: formatNowIndoStamp(),
      danaValidHariIni: formatRupiah(todayStats.danaValidHariIni),
      trxHariIni: String(todayStats.trxHariIni),
      donaturBaruHariIni: String(todayStats.donaturBaruHariIni),
      totalValidBulan: formatRupiah(monthlyMetrics.totalValidRp),
      validTetapBulan: formatRupiah(monthlyMetrics.totalKomitmenValidRp),
      validTambahanBulan: formatRupiah(
        monthlyMetrics.totalDonasiUmumValidRp + monthlyMetrics.totalInsidentilValidRp
      ),
      jumlahTrxBulan: String(monthlyMetrics.validCount),
      pendingBulan: `${monthlyMetrics.pendingCount} trx (${formatRupiah(monthlyMetrics.totalPendingRp)})`,
      donaturAktif: String(overallMetrics.activeCount),
      totalDonatur: String(overallMetrics.totalDonatur),
      donaturBaruBulan: String(monthlyMetrics.donaturBaruBulanIni),
      potensiBulanan: formatRupiah(overallMetrics.potensiPerBulanRp),
      kepatuhanPct: `${monthlyMetrics.compliancePct.toFixed(1)}%`,
      orangBerdonasiBulan: String(monthlyMetrics.uniqueDonorsMonthCount),
      totalValidSemua: formatRupiah(overallMetrics.totalValidRp),
      jumlahTrxSemua: String(overallMetrics.validCount),
      sudahGrupWa: String(overallMetrics.grupJoinedCount),
      belumGrupWa: String(Math.max(0, overallMetrics.totalDonatur - overallMetrics.grupJoinedCount)),
      rincian: '-',
      linkAdmin: 'https://dakwahpelosok.web.id/#/admin',
    };
  }, [brandName, monthLabel, todayIso, todayStats, monthlyMetrics, overallMetrics]);

  const buildCoreDanaMasukReport = (): DashboardReportBundle => {
    const now = new Date();
    const byDate: Record<string, { rp: number; count: number }> = {};
    transaksiList.forEach((t) => {
      if (t.statusVerifikasi !== 'Valid') return;
      const confDate =
        extractIsoDateFromDateStr(t.waktuInput) || extractIsoDateFromDateStr(t.tanggalTransfer);
      if (!confDate) return;
      if (!byDate[confDate]) byDate[confDate] = { rp: 0, count: 0 };
      byDate[confDate].rp += t.nominalTransfer;
      byDate[confDate].count += 1;
    });

    let running = 0;
    const pts = Array.from({ length: 14 }, (_, idx) => {
      const dt = new Date(now.getTime() - (13 - idx) * 86400000);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${d}`;
      const rp = byDate[iso]?.rp || 0;
      running += rp;
      return {
        iso,
        shortLabel: `${d}/${m}`,
        fullLabel: formatTanggalIndo(iso),
        donaturBaru: rp,
        kumulatifTotal: running,
      };
    });

    const rincian = pts
      .slice(-7)
      .map((p) => `• ${p.shortLabel}: *${formatRupiah(p.donaturBaru)}*`)
      .join('\n');
    const title = REPORT_TYPE_MAP.dana_masuk.defaultTitle;
    const messageText = renderReportTemplate(savedReportTemplates.dana_masuk, 'dana_masuk', {
      ...baseTemplateContext,
      judul: title,
      periode: '14 Hari Terakhir (Tgl Konfirmasi)',
      rincian: rincian || '-',
    });

    return {
      title,
      fileName: `Rekap_Dana_Masuk_Valid_${todayIso}`,
      messageText,
      graphicSpec: {
        kind: 'growth',
        brandName,
        title,
        subtitle: 'Dana terverifikasi valid 14 hari terakhir berdasarkan tanggal konfirmasi',
        filterBadge: '14 Hari Terakhir · Valid',
        leftAxisLabel: 'Dana Valid Harian',
        rightAxisLabel: 'Akumulasi 14 Hari',
        valueFormat: 'currency',
        points: pts,
        kpis: [
          { label: 'Hari Ini', value: formatRupiah(todayStats.danaValidHariIni), accent: 'emerald' },
          { label: 'Total 14 Hari', value: formatRupiah(running), accent: 'teal' },
          { label: `Valid ${formatBulanShortLabel(selectedMonth)}`, value: formatRupiah(monthlyMetrics.totalValidRp), accent: 'sky' },
          { label: 'Akumulasi Semua', value: formatRupiah(overallMetrics.totalValidRp), accent: 'slate' },
        ],
        footerNote: `Acuan tanggal konfirmasi · Dicetak ${formatNowIndoStamp()}`,
      },
    };
  };

  const buildCorePertambahanReport = (): DashboardReportBundle => {
    const now = new Date();
    const byDate: Record<string, number> = {};
    donaturList.forEach((d) => {
      const iso = extractIsoDateFromDateStr(d.tanggalDaftar);
      if (iso) byDate[iso] = (byDate[iso] || 0) + 1;
    });
    const firstDt = new Date(now.getTime() - 13 * 86400000);
    const firstIso = `${firstDt.getFullYear()}-${String(firstDt.getMonth() + 1).padStart(2, '0')}-${String(firstDt.getDate()).padStart(2, '0')}`;
    let running = donaturList.filter((d) => {
      const iso = extractIsoDateFromDateStr(d.tanggalDaftar);
      return !iso || iso < firstIso;
    }).length;
    let total14 = 0;
    const pts = Array.from({ length: 14 }, (_, idx) => {
      const dt = new Date(now.getTime() - (13 - idx) * 86400000);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${d}`;
      const baru = byDate[iso] || 0;
      total14 += baru;
      running += baru;
      return {
        shortLabel: `${d}/${m}`,
        fullLabel: formatTanggalIndo(iso),
        donaturBaru: baru,
        kumulatifTotal: running,
      };
    });

    const rincian = pts
      .slice(-7)
      .map((p) => `• ${p.shortLabel}: *+${p.donaturBaru} donatur* (Total ${p.kumulatifTotal})`)
      .join('\n');
    const title = REPORT_TYPE_MAP.pertambahan_donatur.defaultTitle;
    const messageText = renderReportTemplate(
      savedReportTemplates.pertambahan_donatur,
      'pertambahan_donatur',
      {
        ...baseTemplateContext,
        judul: title,
        periode: '14 Hari Terakhir',
        rincian: rincian || '-',
      }
    );

    return {
      title,
      fileName: `Rekap_Pertambahan_Donatur_${todayIso}`,
      messageText,
      graphicSpec: {
        kind: 'growth',
        brandName,
        title,
        subtitle: 'Pendaftaran donatur tetap baru dan akumulasi total 14 hari terakhir',
        filterBadge: '14 Hari Terakhir',
        leftAxisLabel: 'Donatur Baru',
        rightAxisLabel: 'Akumulasi Total',
        valueFormat: 'count',
        points: pts,
        kpis: [
          { label: 'Baru Hari Ini', value: `+${todayStats.donaturBaruHariIni}`, accent: 'emerald' },
          { label: 'Baru 14 Hari', value: `+${total14}`, accent: 'teal' },
          { label: 'Donatur Aktif', value: `${overallMetrics.activeCount}/${overallMetrics.totalDonatur}`, accent: 'sky' },
          { label: 'Potensi / Bln', value: formatRupiah(overallMetrics.potensiPerBulanRp), accent: 'slate' },
        ],
        footerNote: `Pertambahan 14 hari terakhir · Dicetak ${formatNowIndoStamp()}`,
      },
    };
  };

  const buildCoreRingkasanReport = (): DashboardReportBundle => {
    const exec = buildExecutiveAllReport(REPORT_TYPE_MAP.ringkasan_utama.defaultTitle);
    const messageText = renderReportTemplate(
      savedReportTemplates.ringkasan_utama,
      'ringkasan_utama',
      {
        ...baseTemplateContext,
        judul: REPORT_TYPE_MAP.ringkasan_utama.defaultTitle,
        periode: monthLabel,
      }
    );
    return {
      ...exec,
      messageText,
    };
  };

  const buildCoreKomitmenReport = (): DashboardReportBundle => {
    const base = buildKomitmenReport();
    const topNominal = [...commitmentBreakdown.rows]
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    const rincian =
      topNominal.length > 0
        ? topNominal
            .map(
              (r, i) =>
                `${i + 1}. ${r.label}: *${r.count} donatur* (${formatRupiah(r.subtotalRp)}/bln)`
            )
            .join('\n')
        : '-';
    const messageText = renderReportTemplate(
      savedReportTemplates.komitmen_nominal,
      'komitmen_nominal',
      {
        ...baseTemplateContext,
        judul: REPORT_TYPE_MAP.komitmen_nominal.defaultTitle,
        periode: `Status ${tierStatusFilter}`,
        rincian,
      }
    );
    return {
      ...base,
      messageText,
    };
  };

  const buildCoreWilayahReport = (): DashboardReportBundle => {
    const base = buildWilayahReport();
    const wilayahLabel =
      summaryTab === 'pulau' ? 'Pulau' : summaryTab === 'provinsi' ? 'Provinsi' : 'Kab/Kota';
    const topWilayah = summaryRows.slice(0, 10);
    const rincian =
      topWilayah.length > 0
        ? topWilayah
            .map(
              (r, i) =>
                `${i + 1}. ${r.label}: *${r.activeCount} aktif* · Valid ${formatRupiah(r.validBulanRp)}`
            )
            .join('\n')
        : '-';
    const messageText = renderReportTemplate(
      savedReportTemplates.sebaran_wilayah,
      'sebaran_wilayah',
      {
        ...baseTemplateContext,
        judul: REPORT_TYPE_MAP.sebaran_wilayah.defaultTitle,
        periode: `${wilayahLabel} · ${monthLabel}`,
        rincian,
      }
    );
    return {
      ...base,
      messageText,
    };
  };

  const coreReportBuilders: Record<ReportTypeKey, () => DashboardReportBundle> = {
    ringkasan_utama: buildCoreRingkasanReport,
    dana_masuk: buildCoreDanaMasukReport,
    pertambahan_donatur: buildCorePertambahanReport,
    komitmen_nominal: buildCoreKomitmenReport,
    sebaran_wilayah: buildCoreWilayahReport,
  };

  const openReportCenter = (
    tab: 'send' | 'auto' | 'templates' = 'send',
    type: ReportTypeKey = 'ringkasan_utama'
  ) => {
    setReportCenterTab(tab);
    setReportCenterType(type);
    setReportCenterOpen(true);
  };

  const renderKomitmenSection = () => (
    <section className="glass-surface rounded-3xl overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-slate-700/70 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Coins className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Rekap Komitmen Donasi Berdasarkan Nominal</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 safe-wrap">
              Sebaran donatur tetap dan potensi dana per bulan dari Rp 5.000 sampai Rp 1.000.000 serta
              nominal lainnya.
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 rounded-2xl bg-slate-100/90 dark:bg-slate-800/85 p-1 shrink-0 w-fit"
            role="group"
            aria-label="Filter status donatur pada rekap nominal"
          >
            {(['Aktif', 'Semua', 'Non Aktif'] as const).map((st) => {
              const active = tierStatusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTierStatusFilter(st)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/60 dark:border-slate-700/60">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Rekap Komitmen Nominal (Status {tierStatusFilter}):
          </span>
          <DashboardReportActions
            buildReport={buildCoreKomitmenReport}
            onSendAdminGroupReport={onSendAdminGroupReport}
            onNotify={onNotify}
          />
        </div>
      </div>

      <div className="overflow-x-auto clean-scroll">
        <table className="w-full min-w-[660px] text-left border-collapse">
          <thead>
            <tr className="bg-emerald-800 dark:bg-emerald-950 text-white dark:text-emerald-100 text-[11px] font-semibold">
              <th className="py-3 pl-5 pr-3 w-12 text-center">No</th>
              <th className="py-3 px-4">Nominal Komitmen</th>
              <th className="py-3 px-4 text-right">Jumlah Donatur</th>
              <th className="py-3 px-4 w-56">Distribusi</th>
              <th className="py-3 pl-4 pr-5 text-right">Total Potensi / Bulan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/70 text-sm">
            {commitmentBreakdown.rows.map((row, idx) => {
              const barWidth =
                row.count > 0
                  ? Math.max(4, Math.round((row.count / commitmentBreakdown.maxCount) * 100))
                  : 0;
              return (
                <tr
                  key={row.key}
                  className={`transition-colors ${
                    row.isOther
                      ? 'bg-sky-50/55 dark:bg-sky-950/30 hover:bg-sky-50 dark:hover:bg-sky-950/45'
                      : 'odd:bg-white/90 even:bg-emerald-50/35 dark:odd:bg-slate-900/75 dark:even:bg-slate-800/55 hover:bg-teal-50/60 dark:hover:bg-emerald-950/35'
                  }`}
                >
                  <td className="py-2.5 pl-5 pr-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-4 min-w-0">
                    <p
                      className={`text-xs sm:text-sm font-bold tabular-nums ${
                        row.isOther
                          ? 'text-sky-800 dark:text-sky-300'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {row.label}
                    </p>
                    {row.isOther && row.otherDetails.length > 0 && (
                      <p className="mt-1 text-[11px] text-sky-800/90 dark:text-sky-300/90 tabular-nums safe-wrap">
                        {row.otherDetails
                          .map((d) => `${formatRupiah(d.nominal)} (${d.count})`)
                          .join(' · ')}
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap tabular-nums">
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        row.count > 0
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {row.count} donatur
                    </span>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-2 flex-1 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            row.isOther ? 'bg-sky-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <span className="w-11 text-right text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                        {row.pct.toFixed(1)}%
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 pl-4 pr-5 text-right whitespace-nowrap tabular-nums">
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        row.subtotalRp > 0
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {formatRupiah(row.subtotalRp)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-emerald-50/90 dark:bg-emerald-950/60 border-t-2 border-emerald-200 dark:border-emerald-800 font-bold text-xs sm:text-sm">
              <td colSpan={2} className="py-3 pl-5 pr-4 text-emerald-950 dark:text-emerald-100">
                Total Komitmen ({tierStatusFilter})
              </td>
              <td className="py-3 px-4 text-right text-emerald-950 dark:text-emerald-100 tabular-nums whitespace-nowrap">
                {commitmentBreakdown.totalDonors} donatur
              </td>
              <td className="py-3 px-4 text-right text-emerald-800 dark:text-emerald-300 tabular-nums">
                100%
              </td>
              <td className="py-3 pl-4 pr-5 text-right text-emerald-900 dark:text-emerald-200 tabular-nums whitespace-nowrap">
                {formatRupiah(commitmentBreakdown.totalPotensiRp)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );

  const renderWilayahSection = () => (
    <section className="glass-surface rounded-3xl overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-slate-700/70 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Rekap Sebaran Wilayah Donatur Tetap</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Ringkasan jumlah donatur, potensi bulanan, dan dana valid periode{' '}
              {formatBulanLabel(selectedMonth)} serta akumulasi keseluruhan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-slate-100/85 dark:bg-slate-800/80 p-1 w-full xl:w-fit">
            {(
              [
                { key: 'pulau', label: 'Pulau' },
                { key: 'provinsi', label: 'Provinsi' },
                { key: 'kabupaten', label: 'Kabupaten / Kota' },
              ] as const
            ).map((item) => {
              const active = summaryTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSummaryTab(item.key)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/60 dark:border-slate-700/60">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Rekap Sebaran{' '}
            {summaryTab === 'pulau'
              ? 'Pulau'
              : summaryTab === 'provinsi'
              ? 'Provinsi'
              : 'Kabupaten / Kota'}{' '}
            ({formatBulanLabel(selectedMonth)}):
          </span>
          <DashboardReportActions
            buildReport={buildCoreWilayahReport}
            onSendAdminGroupReport={onSendAdminGroupReport}
            onNotify={onNotify}
          />
        </div>
      </div>

      <div className="overflow-x-auto clean-scroll">
        <table className="w-full min-w-[740px] text-left border-collapse">
          <thead>
            <tr className="bg-teal-800 dark:bg-teal-950 text-white dark:text-teal-100 text-[11px] font-semibold">
              <th className="py-3 pl-5 pr-3 w-12 text-center">No</th>
              <th className="py-3 px-4">
                <button
                  type="button"
                  onClick={() => handleSummarySortHeader('label')}
                  className="inline-flex items-center gap-1 hover:text-emerald-200 cursor-pointer"
                >
                  <span>Wilayah</span>
                  {renderSortIcon(summarySortField === 'label', summarySortDir)}
                </button>
              </th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => handleSummarySortHeader('activeCount')}
                  className="inline-flex items-center justify-end gap-1 hover:text-emerald-200 cursor-pointer ml-auto"
                >
                  <span>Donatur Aktif</span>
                  {renderSortIcon(summarySortField === 'activeCount', summarySortDir)}
                </button>
              </th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => handleSummarySortHeader('potensiBulanRp')}
                  className="inline-flex items-center justify-end gap-1 hover:text-emerald-200 cursor-pointer ml-auto"
                >
                  <span>Potensi / Bulan</span>
                  {renderSortIcon(summarySortField === 'potensiBulanRp', summarySortDir)}
                </button>
              </th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => handleSummarySortHeader('lunasBulanIni')}
                  className="inline-flex items-center justify-end gap-1 hover:text-emerald-200 cursor-pointer ml-auto"
                >
                  <span>Lunas Bulan Ini</span>
                  {renderSortIcon(summarySortField === 'lunasBulanIni', summarySortDir)}
                </button>
              </th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => handleSummarySortHeader('validBulanRp')}
                  className="inline-flex items-center justify-end gap-1 hover:text-emerald-200 cursor-pointer ml-auto"
                >
                  <span>Valid Bulan Ini</span>
                  {renderSortIcon(summarySortField === 'validBulanRp', summarySortDir)}
                </button>
              </th>
              <th className="py-3 pl-4 pr-5 text-right">
                <button
                  type="button"
                  onClick={() => handleSummarySortHeader('validSemuaRp')}
                  className="inline-flex items-center justify-end gap-1 hover:text-emerald-200 cursor-pointer ml-auto"
                >
                  <span>Total Valid Keseluruhan</span>
                  {renderSortIcon(summarySortField === 'validSemuaRp', summarySortDir)}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/70 text-sm">
            {summaryRows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
                >
                  Belum ada data untuk ditampilkan pada pengelompokan wilayah ini.
                </td>
              </tr>
            ) : (
              paginatedSummaryRows.items.map((row, index) => (
                <tr
                  key={row.label}
                  className="odd:bg-white/90 even:bg-sky-50/35 dark:odd:bg-slate-900/75 dark:even:bg-slate-800/55 hover:bg-emerald-50/60 dark:hover:bg-teal-950/40 transition-colors"
                >
                  <td className="py-3 pl-5 pr-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {paginatedSummaryRows.startIndex + index + 1}
                  </td>
                  <td className="py-3 px-4 min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 safe-wrap">
                      {row.label}
                    </p>
                    {row.subtitle && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 safe-wrap">
                        {row.subtitle}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                    {row.activeCount}{' '}
                    <span className="text-xs font-normal text-slate-400 dark:text-slate-500">
                      / {row.totalDonatur}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-teal-800 dark:text-teal-300 tabular-nums whitespace-nowrap">
                    {formatRupiah(row.potensiBulanRp)}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-sky-700 dark:text-sky-300 tabular-nums whitespace-nowrap">
                    {row.lunasBulanIni} donatur
                  </td>
                  <td className="py-3 px-4 text-right font-bold text-emerald-800 dark:text-emerald-300 tabular-nums whitespace-nowrap">
                    {formatRupiah(row.validBulanRp)}
                  </td>
                  <td className="py-3 pl-4 pr-5 text-right font-semibold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                    {formatRupiah(row.validSemuaRp)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {summaryRows.length > 0 && (
        <PaginationBar
          totalItems={summaryRows.length}
          currentPage={paginatedSummaryRows.safePage}
          pageSize={summaryPageSize}
          onPageChange={setSummaryPage}
          onPageSizeChange={(next) => {
            setSummaryPageSize(next);
            setSummaryPage(1);
          }}
          itemLabel="wilayah"
        />
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      {/* Header Dashboard Rekap */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Dashboard Rekap Dakwah Pelosok
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 safe-wrap">
            Ringkasan utama periode{' '}
            <strong className="text-emerald-800 dark:text-emerald-300">
              {formatBulanLabel(selectedMonth)}
            </strong>{' '}
            di {config.namaLembaga}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label htmlFor="dash-month" className="sr-only">
            Pilih Periode Bulan
          </label>
          <div className="relative flex items-center">
            <Calendar className="pointer-events-none absolute left-3.5 h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            <input
              id="dash-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="glass-surface rounded-2xl pl-10 pr-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
            />
          </div>
          {!isLoading && (
            <>
              <button
                type="button"
                onClick={() => openReportCenter('send', 'ringkasan_utama')}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                <Bell className="h-3.5 w-3.5 shrink-0" />
                <span>Kirim &amp; Jadwal Rekap</span>
              </button>
              <button
                type="button"
                onClick={() => openReportCenter('auto', autoCfg?.reportType || 'ringkasan_utama')}
                className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  autoCfg?.enabled
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/90 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200'
                    : 'border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-emerald-300'
                }`}
                title="Pengaturan Notifikasi Rekap Otomatis Harian"
              >
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                <span className="tabular-nums">Otomatis {autoScheduleLabel}</span>
                {autoCfg?.enabled && (
                  <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* RINGKASAN KPI UTAMA (Single-Elevation Grid + Akumulasi & Jenis Donatur Strips) */}
      <section className="glass-surface rounded-3xl overflow-hidden">
        {isLoading ? (
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 rounded-2xl bg-slate-100/80 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/70 dark:divide-slate-700/70">
              {/* 1. Potensi Dana per Bulan */}
              <div className="p-5 min-w-0">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Potensi Dana / Bulan
                </p>
                <p className="mt-1.5 text-xl sm:text-2xl font-bold text-teal-800 dark:text-teal-300 tabular-nums safe-wrap">
                  {formatRupiah(overallMetrics.potensiPerBulanRp)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums safe-wrap">
                  Rata-rata {formatRupiah(overallMetrics.rataRataKomitmenRp)} / donatur aktif
                </p>
              </div>

              {/* 2. Total Donatur Aktif */}
              <div className="p-5 min-w-0">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Donatur Tetap Aktif
                </p>
                <p className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {overallMetrics.activeCount}{' '}
                  <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">
                    / {overallMetrics.totalDonatur}
                  </span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums safe-wrap">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    +{monthlyMetrics.donaturBaruBulanIni} baru
                  </span>{' '}
                  bulan ini · {overallMetrics.nonAktifCount} Non Aktif
                </p>
              </div>

              {/* 3. Total Donasi Masuk Bulan Ini */}
              <div className="p-5 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Donasi Masuk ({formatBulanLabel(selectedMonth)})
                  </p>
                  {monthlyMetrics.pendingCount > 0 && (
                    <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
                      {monthlyMetrics.pendingCount} pending
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xl sm:text-2xl font-bold text-emerald-800 dark:text-emerald-300 tabular-nums safe-wrap">
                  {formatRupiah(monthlyMetrics.totalValidRp)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums safe-wrap">
                  Tetap {formatRupiah(monthlyMetrics.totalKomitmenValidRp)} · Umum &amp; Insidentil{' '}
                  {formatRupiah(
                    monthlyMetrics.totalDonasiUmumValidRp + monthlyMetrics.totalInsidentilValidRp
                  )}
                </p>
              </div>

              {/* 4. Orang Berdonasi & Kepatuhan */}
              <div className="p-5 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Orang Berdonasi Bulan Ini
                  </p>
                  <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300 tabular-nums shrink-0">
                    {monthlyMetrics.compliancePct.toFixed(1)}%
                  </span>
                </div>
                <p className="mt-1.5 text-xl sm:text-2xl font-bold text-sky-900 dark:text-sky-200 tabular-nums">
                  {monthlyMetrics.uniqueDonorsMonthCount}{' '}
                  <span className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                    orang
                  </span>
                </p>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all duration-300"
                    style={{ width: `${Math.min(100, monthlyMetrics.compliancePct)}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums safe-wrap">
                  {monthlyMetrics.uniqueTetapMonthCount} Tetap ·{' '}
                  {monthlyMetrics.uniqueInsidentilMonthCount} Insidentil
                </p>
              </div>
            </div>

            {/* Strip Akumulasi Keseluruhan + Pintasan Mutasi/Donatur */}
            <div className="px-5 py-3.5 bg-slate-50/75 dark:bg-slate-900/55 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  Akumulasi Seluruh Periode:
                </span>
                <span>
                  Donasi Valid{' '}
                  <strong className="text-emerald-800 dark:text-emerald-300">
                    {formatRupiah(overallMetrics.totalValidRp)}
                  </strong>{' '}
                  ({overallMetrics.validCount} trx)
                </span>
                <span>
                  Orang Berdonasi{' '}
                  <strong className="text-sky-800 dark:text-sky-300">
                    {overallMetrics.uniquePeopleAllCount}
                  </strong>
                </span>
                <span>
                  Grup WA{' '}
                  <strong>
                    {overallMetrics.grupJoinedCount}/{overallMetrics.grupMinatCount}
                  </strong>
                </span>
                {overallMetrics.pendingCount > 0 && (
                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                    {overallMetrics.pendingCount} menunggu verifikasi
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenMutasi('mutasi')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ReceiptText className="h-3.5 w-3.5 shrink-0" />
                  <span>Mutasi Dana</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMutasi('donatur')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-300 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span>Daftar Donatur</span>
                </button>
              </div>
            </div>

            {/* Strip Rekap Jumlah & Jenis Donatur (Per Bulan / Seluruh Periode) */}
            <div className="px-5 py-3 bg-white/60 dark:bg-slate-900/35 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="font-bold text-slate-800 dark:text-slate-100">
                Rekap Jumlah &amp; Jenis Donatur:
              </span>
              <div
                className="inline-flex items-center gap-0.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/85 p-0.5"
                role="group"
                aria-label="Pilih cakupan rekap jenis donatur"
              >
                <button
                  type="button"
                  onClick={() => setDonorSummaryScope('bulan')}
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    donorSummaryScope === 'bulan'
                      ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {formatBulanShortLabel(selectedMonth)}
                </button>
                <button
                  type="button"
                  onClick={() => setDonorSummaryScope('semua')}
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    donorSummaryScope === 'semua'
                      ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Seluruh Periode
                </button>
              </div>
              <span>
                Tetap Berdonasi{' '}
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {donorSummaryScope === 'bulan'
                    ? monthlyMetrics.uniqueTetapMonthCount
                    : overallMetrics.uniqueTetapAllCount}
                </strong>
              </span>
              <span>
                Insidentil{' '}
                <strong className="text-sky-700 dark:text-sky-300">
                  {donorSummaryScope === 'bulan'
                    ? monthlyMetrics.uniqueInsidentilMonthCount
                    : overallMetrics.uniqueInsidentilAllCount}
                </strong>
              </span>
              <span>
                Aktif <strong>{overallMetrics.activeCount}</strong> · Non Aktif{' '}
                <strong>{overallMetrics.nonAktifCount}</strong>
              </span>
              <span>
                L <strong>{overallMetrics.lakiCount}</strong> · P{' '}
                <strong>{overallMetrics.perempuanCount}</strong>
              </span>
            </div>
          </>
        )}
      </section>

      {/* NAVIGASI REKAP TERFOKUS */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-2xl glass-surface p-1.5 w-fit"
          role="tablist"
          aria-label="Pilih tampilan rekap dashboard"
        >
          {(
            [
              { key: 'grafik', label: 'Grafik & Pertambahan', icon: BarChart3 },
              { key: 'komitmen', label: 'Komitmen Nominal', icon: Coins },
              { key: 'wilayah', label: 'Sebaran Wilayah', icon: MapPin },
              { key: 'semua', label: 'Semua Rekap', icon: LayoutGrid },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveView(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEWPORT REKAP AKTIF */}
      {activeView === 'grafik' && (
        <DashboardCharts
          brandName={brandName}
          donaturList={donaturList}
          transaksiList={transaksiList}
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
          onSendAdminGroupReport={onSendAdminGroupReport}
          onNotify={onNotify}
        />
      )}

      {activeView === 'komitmen' && renderKomitmenSection()}

      {activeView === 'wilayah' && renderWilayahSection()}

      {activeView === 'semua' && (
        <div className="space-y-6">
          <DashboardCharts
            brandName={brandName}
            donaturList={donaturList}
            transaksiList={transaksiList}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onSendAdminGroupReport={onSendAdminGroupReport}
            onNotify={onNotify}
            lockedChartMode="pertambahan"
          />
          <DashboardCharts
            brandName={brandName}
            donaturList={donaturList}
            transaksiList={transaksiList}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onSendAdminGroupReport={onSendAdminGroupReport}
            onNotify={onNotify}
            lockedChartMode="dana_masuk"
          />
          <DashboardCharts
            brandName={brandName}
            donaturList={donaturList}
            transaksiList={transaksiList}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onSendAdminGroupReport={onSendAdminGroupReport}
            onNotify={onNotify}
            lockedChartMode="keuangan"
          />
          {renderKomitmenSection()}
          {renderWilayahSection()}
        </div>
      )}

      {/* Modal Pusat Kirim, Jadwal Otomatis 21:00, & Template Pesan Rekap */}
      <DashboardReportCenter
        isOpen={reportCenterOpen}
        onClose={() => setReportCenterOpen(false)}
        initialTab={reportCenterTab}
        initialReportType={reportCenterType}
        config={config}
        reportBuilders={coreReportBuilders}
        templateContext={baseTemplateContext}
        onSendAdminGroupReport={onSendAdminGroupReport}
        onSaveReportSettings={onSaveReportSettings}
        onRunAutoReportNow={onRunAutoReportNow}
        onNotify={onNotify}
      />
    </div>
  );
};
