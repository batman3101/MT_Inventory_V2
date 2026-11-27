import { useTranslation } from 'react-i18next';
import { useEffect, useState, type ReactNode } from 'react';
import { Card, Spin, Alert, Select, DatePicker, Space } from 'antd';
import {
  InboxOutlined,
  WarningOutlined,
  CloseCircleOutlined,
  TeamOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined
} from '@ant-design/icons';
import { useInventoryStore, useSuppliersStore, useInboundStore, useOutboundStore } from '../store';
import { useFactoryStore } from '../store/factory.store';
import dayjs, { Dayjs } from 'dayjs';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { getLast7DaysInboundAmount, getInboundAmountByPeriod } from '../services/inbound.service';
import { getLast7DaysOutboundAmount, getOutboundAmountByPeriod } from '../services/outbound.service';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import { useChartTheme } from '../components/chartTheme';

const { RangePicker } = DatePicker;

/**
 * Dashboard 페이지
 *
 * ⚠️ 실제 Supabase 데이터를 사용합니다. Mock 데이터 없음!
 */
const Dashboard = () => {
  const { t } = useTranslation();
  const chart = useChartTheme();

  // Zustand 스토어에서 데이터 가져오기
  const { stats: inventoryStats, fetchInventoryStats, isLoading: inventoryLoading, error: inventoryError } = useInventoryStore();
  const { suppliers, fetchSuppliers, isLoading: suppliersLoading } = useSuppliersStore();
  const { recentInbounds, fetchRecentInbounds, isLoading: inboundLoading } = useInboundStore();
  const { recentOutbounds, fetchRecentOutbounds, isLoading: outboundLoading } = useOutboundStore();

  // Factory 상태 - 공장 변경 시 데이터 갱신을 위해 사용
  const { activeFactory, viewingFactory } = useFactoryStore();
  const effectiveFactoryId = viewingFactory?.factory_id ?? activeFactory?.factory_id;

  // 차트 데이터 상태
  const [chartData, setChartData] = useState<Array<{
    date: string;
    inbound: number;
    outbound: number;
  }>>([]);
  const [chartLoading, setChartLoading] = useState(false);

  // 기간 선택 상태
  const [periodType, setPeriodType] = useState<'7days' | 'month' | 'custom'>('7days');
  const [customDateRange, setCustomDateRange] = useState<[Dayjs, Dayjs] | null>(null);

  // 컴포넌트 마운트 시 또는 공장 변경 시 데이터 로드
  useEffect(() => {
    if (!effectiveFactoryId) return;
    fetchInventoryStats();
    fetchSuppliers();
    fetchRecentInbounds(5);
    fetchRecentOutbounds(5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveFactoryId]);

  // 기간 선택 또는 공장 변경될 때마다 차트 데이터 로드
  useEffect(() => {
    if (!effectiveFactoryId) return;
    loadChartData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodType, customDateRange, effectiveFactoryId]);

  // 차트 데이터 로드
  const loadChartData = async () => {
    setChartLoading(true);
    try {
      let inboundData, outboundData;

      if (periodType === '7days') {
        // 최근 7일
        [inboundData, outboundData] = await Promise.all([
          getLast7DaysInboundAmount(),
          getLast7DaysOutboundAmount()
        ]);
      } else if (periodType === 'month') {
        // 최근 한 달
        const endDate = dayjs().format('YYYY-MM-DD');
        const startDate = dayjs().subtract(29, 'day').format('YYYY-MM-DD');
        [inboundData, outboundData] = await Promise.all([
          getInboundAmountByPeriod(startDate, endDate),
          getOutboundAmountByPeriod(startDate, endDate)
        ]);
      } else if (periodType === 'custom' && customDateRange) {
        // 사용자 지정 기간
        const startDate = customDateRange[0].format('YYYY-MM-DD');
        const endDate = customDateRange[1].format('YYYY-MM-DD');
        [inboundData, outboundData] = await Promise.all([
          getInboundAmountByPeriod(startDate, endDate),
          getOutboundAmountByPeriod(startDate, endDate)
        ]);
      } else {
        return;
      }

      // 두 데이터를 날짜별로 병합
      const mergedData = inboundData.map((inbound) => {
        const outbound = outboundData.find(out => out.date === inbound.date);
        return {
          date: dayjs(inbound.date).format('MM/DD'),
          inbound: Math.round(inbound.amount),
          outbound: Math.round(outbound?.amount || 0)
        };
      });

      setChartData(mergedData);
    } catch (error) {
      console.error('차트 데이터 로드 에러:', error);
    } finally {
      setChartLoading(false);
    }
  };

  const isLoading = inventoryLoading || suppliersLoading || inboundLoading || outboundLoading;

  // 재고 없는 항목 계산
  const outOfStockCount = inventoryStats?.totalItems
    ? inventoryStats.totalItems - (inventoryStats.totalQuantity > 0 ? inventoryStats.totalItems : 0)
    : 0;

  // 최근 입고 활동
  const recentInboundActivities = recentInbounds.map(item => ({
    id: `in-${item.inbound_id}`,
    name: `${item.part_code} - ${item.part_name}`,
    qty: `(${item.quantity} ${item.part_unit})`,
    date: item.created_at
  }));

  // 최근 출고 활동
  const recentOutboundActivities = recentOutbounds.map(item => ({
    id: `out-${item.outbound_id}`,
    name: `${item.part_code} - ${item.part_name}`,
    qty: `(${item.quantity} ${item.part_unit})`,
    date: item.created_at
  }));

  if (inventoryError) {
    return (
      <Alert
        message={t('common.error')}
        description={inventoryError}
        type="error"
        showIcon
      />
    );
  }

  // the latest receipts and issues, one line each
  const activityList = (items: typeof recentInboundActivities, icon: ReactNode) =>
    items.length === 0 ? (
      <span className="muted">{t('common.noData')}</span>
    ) : (
      <div className="lines">
        {items.map((item) => (
          <div key={item.id} className="li">
            {icon}
            {/* the name wraps instead of being cut; the quantity never shrinks or hides (audit MT-RESTYLE-01) */}
            <div className="what">
              <span className="nm">{item.name}</span> <span className="qty">{item.qty}</span>
            </div>
            <span className="when">{dayjs(item.date).format('YYYY-MM-DD HH:mm')}</span>
          </div>
        ))}
      </div>
    );

  return (
    <div>
      <PageHeader title={t('dashboard.title')} />

      <Spin spinning={isLoading}>
        {/* colour only where the number is a state: low stock (warn) and out of stock (danger) */}
        <div className="stats">
          <StatCard
            label={t('dashboard.totalInventory')}
            value={inventoryStats?.totalQuantity || 0}
            icon={<InboxOutlined />}
            suffix={t('common.items')}
          />
          <StatCard
            label={t('dashboard.lowStockItems')}
            value={inventoryStats?.lowStockCount || 0}
            icon={<WarningOutlined />}
            tone={(inventoryStats?.lowStockCount || 0) > 0 ? 'warn' : 'ok'}
          />
          <StatCard
            label={t('dashboard.outOfStock')}
            value={outOfStockCount}
            icon={<CloseCircleOutlined />}
            tone={outOfStockCount > 0 ? 'danger' : 'ok'}
          />
          <StatCard
            label={t('dashboard.totalSuppliers')}
            value={suppliers.length}
            icon={<TeamOutlined />}
          />
        </div>

        {/* 최근 7일 입고/출고 금액 차트 */}
        <Card
          className="page-gap"
          title={
            periodType === '7days'
              ? t('dashboard.chartTitle')
              : periodType === 'month'
              ? t('dashboard.chartTitleMonth')
              : t('dashboard.chartTitleCustom')
          }
          loading={chartLoading}
          extra={
            <Space>
              <Select
                value={periodType}
                onChange={(value) => {
                  setPeriodType(value);
                  if (value !== 'custom') {
                    setCustomDateRange(null);
                  }
                }}
                className="w-period"
              >
                <Select.Option value="7days">{t('dashboard.last7Days')}</Select.Option>
                <Select.Option value="month">{t('dashboard.lastMonth')}</Select.Option>
                <Select.Option value="custom">{t('dashboard.customPeriod')}</Select.Option>
              </Select>
              {periodType === 'custom' && (
                <RangePicker
                  value={customDateRange}
                  onChange={(dates) => setCustomDateRange(dates as [Dayjs, Dayjs] | null)}
                  format="YYYY-MM-DD"
                  placeholder={[t('common.startDate'), t('common.endDate')]}
                />
              )}
            </Space>
          }
        >
          <ResponsiveContainer width="100%" height={360}>
            <LineChart
              data={chartData}
              margin={{ top: 12, right: 24, left: 8, bottom: 4 }}
            >
              <CartesianGrid {...chart.grid} />
              <XAxis dataKey="date" {...chart.axis} />
              <YAxis
                tickFormatter={(value) => `${(value / 1000).toFixed(0)}K`}
                {...chart.axis}
              />
              <Tooltip
                formatter={(value: number, name: string) => [
                  `${value.toLocaleString()} VND`,
                  name === 'inbound' ? t('dashboard.inboundAmount') : t('dashboard.outboundAmount')
                ]}
                {...chart.tooltip}
              />
              <Legend
                formatter={(value) => (
                  <span style={chart.legendText}>
                    {value === 'inbound' ? t('dashboard.inboundAmount') : t('dashboard.outboundAmount')}
                  </span>
                )}
              />
              <Line
                type="monotone"
                dataKey="inbound"
                stroke={chart.inbound}
                strokeWidth={2}
                name="inbound"
                dot={{ fill: chart.inbound, r: 3 }}
                activeDot={{ r: 5 }}
                animationBegin={0}
                animationDuration={1500}
                animationEasing="ease-out"
              />
              <Line
                type="monotone"
                dataKey="outbound"
                stroke={chart.outbound}
                strokeWidth={2}
                name="outbound"
                dot={{ fill: chart.outbound, r: 3 }}
                activeDot={{ r: 5 }}
                animationBegin={300}
                animationDuration={1500}
                animationEasing="ease-out"
              />
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <div className="grid-2">
          <Card title={t('dashboard.recentInboundActivity')}>
            {activityList(recentInboundActivities, <ArrowUpOutlined aria-label={t('dashboard.inbound')} />)}
          </Card>
          <Card title={t('dashboard.recentOutboundActivity')}>
            {activityList(recentOutboundActivities, <ArrowDownOutlined aria-label={t('dashboard.outbound')} />)}
          </Card>
        </div>
      </Spin>
    </div>
  );
};

export default Dashboard;
