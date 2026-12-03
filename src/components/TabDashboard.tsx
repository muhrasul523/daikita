import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Calendar,
  Coins,
  LayoutGrid,
  MapPin,
  ReceiptText,
  Users,
} from 'lucide-react';
import { WILAYAH_KABUPATEN } from '../data/wilayah';
import {
  Donatur,
  LembagaConfig,
  PageSizeOption,
  SendAdminGroupReportPayload,
  StatusAktif,
  ToastMessage,
  TransaksiDonasi,
} from '../types';
import {
  buildMonthSequence,
  extractYearMonthFromDateStr,
  formatBulanLabel,
  formatBulanShortLabel,
  formatRupiah,
  getAdjacentYearMonth,
  getCurrentYearMonth,
  normalizeMinatGrup,
  normalizeStatusGrup,
  normalizeWA,
} from '../utils/formatters';
import { DashboardReportBundle, formatNowIndoStamp } from '../utils/dashboardGraphic';
import { DashboardCharts } from './DashboardCharts';
import { DashboardReportActions } from './DashboardReportActions';
import { PaginationBar, slicePaginated } from './PaginationBar';

interface TabDashboardProps {
  config: LembagaConfig;
  donaturList: Donatur[];
  transaksiList: TransaksiDonasi[];
  isLoading: boolean;
  onOpenMutasi: (subView: 'mutasi' | 'donatur') => void;
  onSendAdminGroupReport: (
    payload: SendAdminGroupReportPayload
  ) => Promise<{ ok: boolean; message: string; imageUrl?: string }>;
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

  const brandName = config.namaLembaga || 'DAIKITA — Dakwah Pelosok';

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

  const buildPotensiCardReport = (): DashboardReportBundle => {
    const activeOnly = donaturList.filter((d) => d.statusAktif === 'Aktif');
    const tierCounts = new Map<number, number>();
    activeOnly.forEach((d) => {
      const n = Math.round(d.nominalKomitmen || 0);
      tierCounts.set(n, (tierCounts.get(n) || 0) + 1);
    });
    const topTiers = Array.from(tierCounts.entries())
      .map(([nominal, count]) => ({ nominal, count, subtotal: nominal * count }))
      .sort((a, b) => b.subtotal - a.subtotal)
      .slice(0, 8);

    const title = `Potensi Dana Komitmen per Bulan (${monthLabel})`;
    const lines = [
      `*[${brandName}] ${title}*`,
      `Dicetak: ${formatNowIndoStamp()}`,
      '',
      `• Total Potensi Dana / Bulan: *${formatRupiah(overallMetrics.potensiPerBulanRp)}*`,
      `• Jumlah Donatur Tetap Aktif: *${overallMetrics.activeCount} donatur* (dari ${overallMetrics.totalDonatur} terdaftar)`,
      `• Rata-rata Komitmen / Donatur Aktif: *${formatRupiah(overallMetrics.rataRataKomitmenRp)}*`,
      '',
      `*Nominal Penyumbang Potensi Terbesar:*`,
      ...(topTiers.length > 0
        ? topTiers.map(
            (t, i) =>
              `${i + 1}. ${formatRupiah(t.nominal)} × ${t.count} donatur = *${formatRupiah(t.subtotal)}*`
          )
        : ['- Belum ada data donatur aktif']),
    ];

    return {
      title,
      fileName: `Potensi_Dana_Bulanan_${selectedMonth}`,
      messageText: lines.join('\n'),
      graphicSpec: {
        kind: 'horizontalBars',
        brandName,
        title,
        subtitle: 'Komposisi kontribusi potensi dana bulanan berdasarkan nominal komitmen donatur aktif',
        filterBadge: `Donatur Aktif: ${overallMetrics.activeCount} · Acuan ${monthLabel}`,
        kpis: [
          {
            label: 'Potensi Dana / Bulan',
            value: formatRupiah(overallMetrics.potensiPerBulanRp),
            accent: 'teal',
          },
          {
            label: 'Donatur Tetap Aktif',
            value: `${overallMetrics.activeCount} donatur`,
            sublabel: `Dari ${overallMetrics.totalDonatur} total`,
            accent: 'emerald',
          },
          {
            label: 'Rata-rata Komitmen',
            value: formatRupiah(overallMetrics.rataRataKomitmenRp),
            sublabel: 'Per donatur aktif / bulan',
            accent: 'sky',
          },
        ],
        sectionHeading: 'Kontribusi Potensi Terbesar per Nominal Komitmen (Donatur Aktif)',
        items: topTiers.map((t) => ({
          label: formatRupiah(t.nominal),
          sublabel: `${t.count} donatur aktif`,
          value: t.subtotal,
          valueText: formatRupiah(t.subtotal),
          secondaryText: `${
            overallMetrics.potensiPerBulanRp > 0
              ? ((t.subtotal / overallMetrics.potensiPerBulanRp) * 100).toFixed(1)
              : '0.0'
          }% dari total`,
          color: '#0D9488',
        })),
        emptyText: 'Belum ada donatur tetap aktif.',
      },
    };
  };

  const buildDonaturAktifCardReport = (): DashboardReportBundle => {
    const belumGender = Math.max(
      0,
      overallMetrics.totalDonatur - overallMetrics.lakiCount - overallMetrics.perempuanCount
    );
    const title = `Rekap Donatur Tetap Aktif (${monthLabel})`;
    const lines = [
      `*[${brandName}] ${title}*`,
      `Dicetak: ${formatNowIndoStamp()}`,
      '',
      `• Total Donatur Tetap Terdaftar: *${overallMetrics.totalDonatur} donatur*`,
      `• Status Aktif: *${overallMetrics.activeCount} donatur*`,
      `• Status Non Aktif: *${overallMetrics.nonAktifCount} donatur*`,
      `• Pendaftar Baru (${monthLabel}): *+${monthlyMetrics.donaturBaruBulanIni} donatur*`,
      `• Gender: Laki-laki ${overallMetrics.lakiCount} · Perempuan ${overallMetrics.perempuanCount}${belumGender > 0 ? ` · Belum diisi ${belumGender}` : ''}`,
      `• Grup WA Donatur: *${overallMetrics.grupJoinedCount}/${overallMetrics.grupMinatCount}* sudah bergabung`,
    ];

    return {
      title,
      fileName: `Donatur_Tetap_Aktif_${selectedMonth}`,
      messageText: lines.join('\n'),
      graphicSpec: {
        kind: 'donutBreakdown',
        brandName,
        title,
        subtitle: `Status keaktifan, gender, dan keikutsertaan Grup WA donatur tetap per ${monthLabel}`,
        filterBadge: `Periode: ${monthLabel}`,
        kpis: [
          { label: 'Donatur Aktif', value: `${overallMetrics.activeCount}`, accent: 'emerald' },
          { label: 'Non Aktif', value: `${overallMetrics.nonAktifCount}`, accent: 'slate' },
          {
            label: `Baru (${formatBulanShortLabel(selectedMonth)})`,
            value: `+${monthlyMetrics.donaturBaruBulanIni}`,
            accent: 'teal',
          },
          {
            label: 'Grup WA',
            value: `${overallMetrics.grupJoinedCount}/${overallMetrics.grupMinatCount}`,
            accent: 'sky',
          },
        ],
        centerTitle: 'TOTAL TERDAFTAR',
        centerValue: `${overallMetrics.totalDonatur}`,
        centerSublabel: `${overallMetrics.activeCount} Aktif`,
        segments: [
          {
            label: 'Donatur Tetap Aktif',
            value: overallMetrics.activeCount,
            valueText: `${overallMetrics.activeCount} donatur`,
            sublabel: `Potensi ${formatRupiah(overallMetrics.potensiPerBulanRp)}/bln`,
            color: '#10B981',
          },
          {
            label: 'Donatur Tetap Non Aktif',
            value: overallMetrics.nonAktifCount,
            valueText: `${overallMetrics.nonAktifCount} donatur`,
            sublabel: 'Sedang tidak aktif / jeda',
            color: '#94A3B8',
          },
        ],
        extraBarsHeading: 'Komposisi Gender & Grup WhatsApp',
        extraBars: [
          {
            label: 'Laki-laki',
            value: overallMetrics.lakiCount,
            valueText: `${overallMetrics.lakiCount} donatur`,
            color: '#059669',
          },
          {
            label: 'Perempuan',
            value: overallMetrics.perempuanCount,
            valueText: `${overallMetrics.perempuanCount} donatur`,
            color: '#0EA5E9',
          },
          {
            label: 'Sudah Bergabung Grup WA',
            sublabel: `Dari ${overallMetrics.grupMinatCount} donatur yang berminat`,
            value: overallMetrics.grupJoinedCount,
            valueText: `${overallMetrics.grupJoinedCount} donatur`,
            color: '#0D9488',
          },
        ],
      },
    };
  };

  const buildDonasiMasukCardReport = (): DashboardReportBundle => {
    const tambahanTotal =
      monthlyMetrics.totalDonasiUmumValidRp + monthlyMetrics.totalInsidentilValidRp;
    const realisasiPct =
      overallMetrics.potensiPerBulanRp > 0
        ? Math.round((monthlyMetrics.totalValidRp / overallMetrics.potensiPerBulanRp) * 1000) / 10
        : 0;
    const title = `Rekap Donasi Masuk — ${monthLabel}`;
    const lines = [
      `*[${brandName}] ${title}*`,
      `Dicetak: ${formatNowIndoStamp()}`,
      '',
      `• Total Donasi Valid Masuk: *${formatRupiah(monthlyMetrics.totalValidRp)}* (${monthlyMetrics.validCount} transaksi)`,
      `  ↳ Komitmen Donatur Tetap: *${formatRupiah(monthlyMetrics.totalKomitmenValidRp)}*`,
      `  ↳ Donasi Umum (Kelebihan Tetap): *${formatRupiah(monthlyMetrics.totalDonasiUmumValidRp)}*`,
      `  ↳ Donatur Insidentil: *${formatRupiah(monthlyMetrics.totalInsidentilValidRp)}*`,
      `• Menunggu Verifikasi (Pending): *${formatRupiah(monthlyMetrics.totalPendingRp)}* (${monthlyMetrics.pendingCount} trx)`,
      `• Target Potensi / Bulan: ${formatRupiah(overallMetrics.potensiPerBulanRp)} (Realisasi ${realisasiPct.toFixed(1)}%)`,
    ];

    return {
      title,
      fileName: `Donasi_Masuk_${selectedMonth}`,
      messageText: lines.join('\n'),
      graphicSpec: {
        kind: 'horizontalBars',
        brandName,
        title,
        subtitle: `Rincian pemasukan donasi valid, komitmen tetap, umum & insidentil, serta pending periode ${monthLabel}`,
        filterBadge: `Periode: ${monthLabel} · Realisasi ${realisasiPct.toFixed(1)}%`,
        kpis: [
          {
            label: 'Total Valid Masuk',
            value: formatRupiah(monthlyMetrics.totalValidRp),
            sublabel: `${monthlyMetrics.validCount} transaksi valid`,
            accent: 'emerald',
          },
          {
            label: 'Komitmen Tetap',
            value: formatRupiah(monthlyMetrics.totalKomitmenValidRp),
            accent: 'teal',
          },
          {
            label: 'Umum & Insidentil',
            value: formatRupiah(tambahanTotal),
            sublabel: `Umum ${formatRupiah(monthlyMetrics.totalDonasiUmumValidRp)}`,
            accent: 'sky',
          },
          {
            label: 'Pending Verifikasi',
            value: formatRupiah(monthlyMetrics.totalPendingRp),
            sublabel: `${monthlyMetrics.pendingCount} transaksi`,
            accent: 'amber',
          },
        ],
        sectionHeading: `Perbandingan Target & Realisasi Dana (${monthLabel})`,
        items: [
          {
            label: 'Target Potensi Komitmen Aktif',
            sublabel: `${overallMetrics.activeCount} donatur aktif`,
            value: overallMetrics.potensiPerBulanRp,
            valueText: formatRupiah(overallMetrics.potensiPerBulanRp),
            color: '#94A3B8',
          },
          {
            label: 'Total Donasi Valid Masuk',
            sublabel: `${monthlyMetrics.validCount} transaksi terverifikasi`,
            value: monthlyMetrics.totalValidRp,
            valueText: formatRupiah(monthlyMetrics.totalValidRp),
            secondaryText: `${realisasiPct.toFixed(1)}% dari target`,
            color: '#10B981',
          },
          {
            label: 'Porsi Komitmen Donatur Tetap',
            value: monthlyMetrics.totalKomitmenValidRp,
            valueText: formatRupiah(monthlyMetrics.totalKomitmenValidRp),
            color: '#0D9488',
          },
          {
            label: 'Donasi Umum (Kelebihan Tetap)',
            value: monthlyMetrics.totalDonasiUmumValidRp,
            valueText: formatRupiah(monthlyMetrics.totalDonasiUmumValidRp),
            color: '#0EA5E9',
          },
          {
            label: 'Donatur Insidentil',
            value: monthlyMetrics.totalInsidentilValidRp,
            valueText: formatRupiah(monthlyMetrics.totalInsidentilValidRp),
            color: '#6366F1',
          },
          {
            label: 'Menunggu Verifikasi (Pending)',
            sublabel: `${monthlyMetrics.pendingCount} transaksi belum diverifikasi`,
            value: monthlyMetrics.totalPendingRp,
            valueText: formatRupiah(monthlyMetrics.totalPendingRp),
            color: '#F59E0B',
          },
        ],
      },
    };
  };

  const buildOrangBerdonasiCardReport = (): DashboardReportBundle => {
    const belumLunas = Math.max(0, monthlyMetrics.activeCount - monthlyMetrics.lunasActiveCount);
    const title = `Orang Berdonasi & Kepatuhan — ${monthLabel}`;
    const lines = [
      `*[${brandName}] ${title}*`,
      `Dicetak: ${formatNowIndoStamp()}`,
      '',
      `• Total Orang Berdonasi (${monthLabel}): *${monthlyMetrics.uniqueDonorsMonthCount} orang*`,
      `  ↳ Donatur Tetap: *${monthlyMetrics.uniqueTetapMonthCount} orang*`,
      `  ↳ Donatur Insidentil: *${monthlyMetrics.uniqueInsidentilMonthCount} orang*`,
      `• Kepatuhan Donatur Tetap Aktif: *${monthlyMetrics.compliancePct.toFixed(1)}%* (${monthlyMetrics.lunasActiveCount} lunas dari ${monthlyMetrics.activeCount} aktif)`,
      `• Donatur Aktif Belum Lunas: *${belumLunas} donatur*`,
    ];

    return {
      title,
      fileName: `Orang_Berdonasi_Kepatuhan_${selectedMonth}`,
      messageText: lines.join('\n'),
      graphicSpec: {
        kind: 'donutBreakdown',
        brandName,
        title,
        subtitle: `Tingkat kepatuhan donatur tetap aktif serta partisipasi donatur insidentil periode ${monthLabel}`,
        filterBadge: `Periode: ${monthLabel} · Kepatuhan ${monthlyMetrics.compliancePct.toFixed(1)}%`,
        kpis: [
          {
            label: 'Total Orang Berdonasi',
            value: `${monthlyMetrics.uniqueDonorsMonthCount} orang`,
            accent: 'sky',
          },
          {
            label: 'Donatur Tetap Lunas',
            value: `${monthlyMetrics.lunasActiveCount}/${monthlyMetrics.activeCount}`,
            sublabel: `Kepatuhan ${monthlyMetrics.compliancePct.toFixed(1)}%`,
            accent: 'emerald',
          },
          {
            label: 'Donatur Insidentil',
            value: `${monthlyMetrics.uniqueInsidentilMonthCount} orang`,
            accent: 'teal',
          },
          {
            label: 'Aktif Belum Lunas',
            value: `${belumLunas} donatur`,
            accent: 'amber',
          },
        ],
        centerTitle: 'KEPATUHAN',
        centerValue: `${monthlyMetrics.compliancePct.toFixed(1)}%`,
        centerSublabel: `${monthlyMetrics.uniqueDonorsMonthCount} org berdonasi`,
        segments: [
          {
            label: 'Donatur Tetap Aktif Lunas',
            value: monthlyMetrics.lunasActiveCount,
            valueText: `${monthlyMetrics.lunasActiveCount} orang`,
            sublabel: `Dari ${monthlyMetrics.activeCount} donatur aktif`,
            color: '#10B981',
          },
          {
            label: 'Donatur Tetap Aktif Belum Lunas',
            value: belumLunas,
            valueText: `${belumLunas} orang`,
            sublabel: 'Belum terverifikasi valid bulan ini',
            color: '#CBD5E1',
          },
          {
            label: 'Donatur Insidentil Berdonasi',
            value: monthlyMetrics.uniqueInsidentilMonthCount,
            valueText: `${monthlyMetrics.uniqueInsidentilMonthCount} orang`,
            sublabel: 'Donatur di luar daftar tetap',
            color: '#0EA5E9',
          },
        ],
      },
    };
  };

  const buildAkumulasiReport = (): DashboardReportBundle => {
    const title = 'Rekap Akumulasi Seluruh Periode';
    const lines = [
      `*[${brandName}] ${title}*`,
      `Dicetak: ${formatNowIndoStamp()}`,
      '',
      `• Total Donasi Valid Masuk: *${formatRupiah(overallMetrics.totalValidRp)}* (${overallMetrics.validCount} transaksi)`,
      `  ↳ Komitmen Donatur Tetap: *${formatRupiah(overallMetrics.totalKomitmenValidRp)}*`,
      `  ↳ Donasi Umum (Kelebihan Tetap): *${formatRupiah(overallMetrics.totalDonasiUmumValidRp)}*`,
      `  ↳ Donatur Insidentil: *${formatRupiah(overallMetrics.totalInsidentilValidRp)}*`,
      `• Total Orang Berdonasi (Unik): *${overallMetrics.uniquePeopleAllCount} orang* (${overallMetrics.uniqueTetapAllCount} Tetap · ${overallMetrics.uniqueInsidentilAllCount} Insidentil)`,
      `• Donatur Tetap Terdaftar: *${overallMetrics.totalDonatur}* (${overallMetrics.activeCount} Aktif · ${overallMetrics.nonAktifCount} Non Aktif)`,
      `• Potensi Komitmen / Bulan: *${formatRupiah(overallMetrics.potensiPerBulanRp)}*`,
      `• Grup WA Donatur: *${overallMetrics.grupJoinedCount}/${overallMetrics.grupMinatCount}* bergabung`,
      ...(overallMetrics.pendingCount > 0
        ? [`• Menunggu Verifikasi (Semua Periode): *${overallMetrics.pendingCount} transaksi*`]
        : []),
    ];

    return {
      title,
      fileName: `Akumulasi_Seluruh_Periode`,
      messageText: lines.join('\n'),
      graphicSpec: {
        kind: 'donutBreakdown',
        brandName,
        title,
        subtitle: 'Akumulasi total dana valid, partisipasi donatur, dan keanggotaan Grup WA sepanjang waktu',
        filterBadge: 'Cakupan: Seluruh Periode',
        kpis: [
          {
            label: 'Total Valid Keseluruhan',
            value: formatRupiah(overallMetrics.totalValidRp),
            sublabel: `${overallMetrics.validCount} transaksi valid`,
            accent: 'emerald',
          },
          {
            label: 'Orang Berdonasi',
            value: `${overallMetrics.uniquePeopleAllCount} orang`,
            sublabel: `${overallMetrics.uniqueTetapAllCount} Tetap · ${overallMetrics.uniqueInsidentilAllCount} Insid`,
            accent: 'sky',
          },
          {
            label: 'Donatur Tetap Aktif',
            value: `${overallMetrics.activeCount} / ${overallMetrics.totalDonatur}`,
            sublabel: `Potensi ${formatRupiah(overallMetrics.potensiPerBulanRp)}/bln`,
            accent: 'teal',
          },
          {
            label: 'Grup WA & Pending',
            value: `${overallMetrics.grupJoinedCount}/${overallMetrics.grupMinatCount} Grup`,
            sublabel: `${overallMetrics.pendingCount} trx pending`,
            accent: 'amber',
          },
        ],
        centerTitle: 'TOTAL VALID',
        centerValue: formatRupiah(overallMetrics.totalValidRp),
        centerSublabel: `${overallMetrics.validCount} transaksi`,
        segments: [
          {
            label: 'Komitmen Donatur Tetap',
            value: overallMetrics.totalKomitmenValidRp,
            valueText: formatRupiah(overallMetrics.totalKomitmenValidRp),
            color: '#10B981',
          },
          {
            label: 'Donasi Umum (Kelebihan Tetap)',
            value: overallMetrics.totalDonasiUmumValidRp,
            valueText: formatRupiah(overallMetrics.totalDonasiUmumValidRp),
            color: '#0EA5E9',
          },
          {
            label: 'Donatur Insidentil',
            value: overallMetrics.totalInsidentilValidRp,
            valueText: formatRupiah(overallMetrics.totalInsidentilValidRp),
            color: '#6366F1',
          },
        ],
        extraBarsHeading: 'Ringkasan Donatur & Partisipasi Keseluruhan',
        extraBars: [
          {
            label: 'Donatur Tetap Aktif',
            value: overallMetrics.activeCount,
            valueText: `${overallMetrics.activeCount} donatur`,
            secondaryText: `${overallMetrics.nonAktifCount} Non Aktif`,
            color: '#10B981',
          },
          {
            label: 'Orang Berdonasi (Tetap)',
            value: overallMetrics.uniqueTetapAllCount,
            valueText: `${overallMetrics.uniqueTetapAllCount} orang`,
            color: '#0D9488',
          },
          {
            label: 'Orang Berdonasi (Insidentil)',
            value: overallMetrics.uniqueInsidentilAllCount,
            valueText: `${overallMetrics.uniqueInsidentilAllCount} orang`,
            color: '#0EA5E9',
          },
        ],
      },
    };
  };

  const buildJenisDonaturReport = (scope: 'bulan' | 'semua'): DashboardReportBundle => {
    const isBulan = scope === 'bulan';
    const scopeLabel = isBulan ? `Periode ${monthLabel}` : 'Seluruh Periode';
    const tetapBerdonasi = isBulan
      ? monthlyMetrics.uniqueTetapMonthCount
      : overallMetrics.uniqueTetapAllCount;
    const insidBerdonasi = isBulan
      ? monthlyMetrics.uniqueInsidentilMonthCount
      : overallMetrics.uniqueInsidentilAllCount;
    const totalBerdonasi = tetapBerdonasi + insidBerdonasi;
    const belumGender = Math.max(
      0,
      overallMetrics.totalDonatur - overallMetrics.lakiCount - overallMetrics.perempuanCount
    );
    const title = `Rekap Jumlah Donatur & Jenisnya — ${scopeLabel}`;

    const lines = [
      `*[${brandName}] ${title}*`,
      `Dicetak: ${formatNowIndoStamp()}`,
      '',
      `*1. Basis Donatur Tetap Terdaftar:*`,
      `• Total Terdaftar: *${overallMetrics.totalDonatur} donatur*`,
      `• Donatur Tetap Aktif: *${overallMetrics.activeCount} donatur*`,
      `• Donatur Tetap Non Aktif: *${overallMetrics.nonAktifCount} donatur*`,
      ...(isBulan ? [`• Donatur Baru (${monthLabel}): *+${monthlyMetrics.donaturBaruBulanIni} donatur*`] : []),
      '',
      `*2. Partisipasi Berdonasi (${scopeLabel}):*`,
      `• Total Orang Berdonasi: *${totalBerdonasi} orang*`,
      `• Jenis Donatur Tetap: *${tetapBerdonasi} orang*`,
      `• Jenis Donatur Insidentil: *${insidBerdonasi} orang*`,
      ...(isBulan
        ? [`• Kepatuhan Donatur Aktif: *${monthlyMetrics.compliancePct.toFixed(1)}%* (${monthlyMetrics.lunasActiveCount}/${monthlyMetrics.activeCount})`]
        : []),
      '',
      `*3. Gender & Grup WA Donatur Tetap:*`,
      `• Laki-laki: *${overallMetrics.lakiCount}* · Perempuan: *${overallMetrics.perempuanCount}*${belumGender > 0 ? ` · Belum diisi: ${belumGender}` : ''}`,
      `• Grup WA: *${overallMetrics.grupJoinedCount}* sudah bergabung dari *${overallMetrics.grupMinatCount}* yang berminat`,
    ];

    return {
      title,
      fileName: `Rekap_Jumlah_Jenis_Donatur_${isBulan ? selectedMonth : 'Seluruh_Periode'}`,
      messageText: lines.join('\n'),
      graphicSpec: {
        kind: 'donutBreakdown',
        brandName,
        title,
        subtitle: `Rincian jumlah donatur berdasarkan jenis (Tetap vs Insidentil), status keaktifan, gender, dan Grup WA`,
        filterBadge: `Cakupan: ${scopeLabel}`,
        kpis: [
          {
            label: 'Donatur Tetap Aktif',
            value: `${overallMetrics.activeCount}`,
            sublabel: `${overallMetrics.nonAktifCount} Non Aktif`,
            accent: 'emerald',
          },
          {
            label: `Berdonasi (${isBulan ? formatBulanShortLabel(selectedMonth) : 'Semua'})`,
            value: `${totalBerdonasi} orang`,
            sublabel: `${tetapBerdonasi} Tetap · ${insidBerdonasi} Insid`,
            accent: 'sky',
          },
          {
            label: 'Laki-laki / Perempuan',
            value: `${overallMetrics.lakiCount} / ${overallMetrics.perempuanCount}`,
            accent: 'teal',
          },
          {
            label: 'Grup WA Donatur',
            value: `${overallMetrics.grupJoinedCount}/${overallMetrics.grupMinatCount}`,
            sublabel: 'Sudah bergabung / minat',
            accent: 'slate',
          },
        ],
        centerTitle: isBulan ? 'BERDONASI BLN INI' : 'BERDONASI SEMUA',
        centerValue: `${totalBerdonasi} org`,
        centerSublabel: `${tetapBerdonasi} Tetap · ${insidBerdonasi} Insid`,
        segments: [
          {
            label: `Donatur Tetap Berdonasi (${scopeLabel})`,
            value: tetapBerdonasi,
            valueText: `${tetapBerdonasi} orang`,
            sublabel: isBulan
              ? `Kepatuhan ${monthlyMetrics.compliancePct.toFixed(1)}%`
              : 'Unik sepanjang periode',
            color: '#10B981',
          },
          {
            label: `Donatur Insidentil (${scopeLabel})`,
            value: insidBerdonasi,
            valueText: `${insidBerdonasi} orang`,
            sublabel: 'Donatur di luar daftar tetap',
            color: '#0EA5E9',
          },
        ],
        extraBarsHeading: 'Rincian Status, Gender & Grup WA Donatur Tetap',
        extraBars: [
          {
            label: 'Donatur Tetap Aktif',
            value: overallMetrics.activeCount,
            valueText: `${overallMetrics.activeCount} donatur`,
            color: '#10B981',
          },
          {
            label: 'Donatur Tetap Non Aktif',
            value: overallMetrics.nonAktifCount,
            valueText: `${overallMetrics.nonAktifCount} donatur`,
            color: '#94A3B8',
          },
          {
            label: 'Gender: Laki-laki',
            value: overallMetrics.lakiCount,
            valueText: `${overallMetrics.lakiCount} donatur`,
            color: '#0D9488',
          },
          {
            label: 'Gender: Perempuan',
            value: overallMetrics.perempuanCount,
            valueText: `${overallMetrics.perempuanCount} donatur`,
            color: '#38BDF8',
          },
          {
            label: 'Sudah Bergabung Grup WA',
            sublabel: `Dari ${overallMetrics.grupMinatCount} berminat`,
            value: overallMetrics.grupJoinedCount,
            valueText: `${overallMetrics.grupJoinedCount} donatur`,
            color: '#6366F1',
          },
        ],
      },
    };
  };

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

  const buildActiveSubtabReport = (): DashboardReportBundle => {
    if (activeView === 'komitmen') return buildKomitmenReport();
    if (activeView === 'wilayah') return buildWilayahReport();
    if (activeView === 'semua') {
      return buildExecutiveAllReport(`Semua Rekap Dashboard — ${monthLabel}`);
    }
    return buildExecutiveAllReport(`Ringkasan Grafik & Pertambahan — ${monthLabel}`);
  };

  const activeSubtabLabel =
    activeView === 'grafik'
      ? 'Grafik & Pertambahan'
      : activeView === 'komitmen'
      ? `Komitmen (${tierStatusFilter})`
      : activeView === 'wilayah'
      ? `Wilayah (${summaryTab === 'pulau' ? 'Pulau' : summaryTab === 'provinsi' ? 'Provinsi' : 'Kab/Kota'})`
      : 'Semua Rekap';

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
            Notifikasi Grup Admin (Komitmen Nominal · Status {tierStatusFilter}):
          </span>
          <DashboardReportActions
            buildReport={buildKomitmenReport}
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
            Notifikasi Grup Admin (Sebaran{' '}
            {summaryTab === 'pulau'
              ? 'Pulau'
              : summaryTab === 'provinsi'
              ? 'Provinsi'
              : 'Kabupaten / Kota'}{' '}
            · {formatBulanLabel(selectedMonth)}):
          </span>
          <DashboardReportActions
            buildReport={buildWilayahReport}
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
            <DashboardReportActions
              buildReport={() =>
                buildExecutiveAllReport(`Ringkasan Utama Dashboard — ${formatBulanLabel(selectedMonth)}`)
              }
              onSendAdminGroupReport={onSendAdminGroupReport}
              onNotify={onNotify}
            />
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
              <div className="p-5 min-w-0 flex flex-col justify-between gap-3">
                <div>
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
                <DashboardReportActions
                  variant="compact"
                  buildReport={buildPotensiCardReport}
                  onSendAdminGroupReport={onSendAdminGroupReport}
                  onNotify={onNotify}
                />
              </div>

              {/* 2. Total Donatur Aktif */}
              <div className="p-5 min-w-0 flex flex-col justify-between gap-3">
                <div>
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
                <DashboardReportActions
                  variant="compact"
                  buildReport={buildDonaturAktifCardReport}
                  onSendAdminGroupReport={onSendAdminGroupReport}
                  onNotify={onNotify}
                />
              </div>

              {/* 3. Total Donasi Masuk Bulan Ini */}
              <div className="p-5 min-w-0 flex flex-col justify-between gap-3">
                <div>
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
                <DashboardReportActions
                  variant="compact"
                  buildReport={buildDonasiMasukCardReport}
                  onSendAdminGroupReport={onSendAdminGroupReport}
                  onNotify={onNotify}
                />
              </div>

              {/* 4. Orang Berdonasi & Kepatuhan */}
              <div className="p-5 min-w-0 flex flex-col justify-between gap-3">
                <div>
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
                <DashboardReportActions
                  variant="compact"
                  buildReport={buildOrangBerdonasiCardReport}
                  onSendAdminGroupReport={onSendAdminGroupReport}
                  onNotify={onNotify}
                />
              </div>
            </div>

            {/* Strip Akumulasi Keseluruhan + Notif Grup Admin + Pintasan Mutasi/Donatur */}
            <div className="px-5 py-3.5 bg-slate-50/75 dark:bg-slate-900/55 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Notifikasi Akumulasi Seluruh Periode:
                </span>
                <DashboardReportActions
                  buildReport={buildAkumulasiReport}
                  onSendAdminGroupReport={onSendAdminGroupReport}
                  onNotify={onNotify}
                />
              </div>
            </div>

            {/* Strip Rekap Jumlah & Jenis Donatur (Per Bulan / Seluruh Periode) */}
            <div className="px-5 py-3.5 bg-white/60 dark:bg-slate-900/35 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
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

              <DashboardReportActions
                buildReport={() => buildJenisDonaturReport(donorSummaryScope)}
                onSendAdminGroupReport={onSendAdminGroupReport}
                onNotify={onNotify}
                className="shrink-0"
              />
            </div>
          </>
        )}
      </section>

      {/* NAVIGASI REKAP TERFOKUS (Menghindari tampilan penuh & tumpang tindih) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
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

        {!isLoading && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Subtab aktif ({activeSubtabLabel}):
            </span>
            <DashboardReportActions
              buildReport={buildActiveSubtabReport}
              onSendAdminGroupReport={onSendAdminGroupReport}
              onNotify={onNotify}
            />
          </div>
        )}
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
    </div>
  );
};
