import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Cookies from 'js-cookie';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import LeadStatusUpdateModal from './LeadStatusUpdateModal';
import {createSalesManagementRoute, DEFAULT_SALES_STATUS, normalizeSalesStatus, resolveSalesManagementTarget, SALES_STATUS_LABELS,} from './salesManagementRoutes';
import TableSkeleton from '../../../components/table/TableSkeleton';

const API_URL =process.env.REACT_APP_API_URL;
const PAGE_SIZE = 10;


const formatDateTime = (value) => {
  if (!value) return 'N/A';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'N/A';

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getLeadRemark = (lead) => {
  const value = [
    lead?.reason,
    lead?.remark,
    lead?.remarks,
    lead?.comment,
    lead?.comments,
    lead?.statusRemark,
  ].find((item) => item !== undefined && item !== null && item !== '');

  if (Array.isArray(value)) {
    return value
      .map((item) => (
        typeof item === 'object'
          ? item?.remark || item?.comment || item?.message || item?.text
          : item
      ))
      .filter(Boolean)
      .join(' · ');
  }

  if (value && typeof value === 'object') {
    return value.remark || value.comment || value.message || value.text || '';
  }

  return value == null ? '' : String(value);
};

const getLeadActivityTimestamp = (lead) => {
  const activityValue = [
    'activityAt',
    'lastActivityAt',
    'statusUpdatedAt',
    'assignedAt',
    'updatedAt',
    'createdAt',
  ].find((key) => lead?.[key]);

  if (!activityValue) return 0;

  const timestamp = new Date(lead[activityValue]).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const sortLeadsByLatestActivity = (leadList) => (
  [...leadList].sort(
    (firstLead, secondLead) =>
      getLeadActivityTimestamp(secondLead) - getLeadActivityTimestamp(firstLead)
  )
);

const getStatusLabel = (status) => {
  const normalized = normalizeSalesStatus(status);

  return SALES_STATUS_LABELS[normalized] || 'Pending';
};

const getStatusStyle = (status) => {
  const normalized = normalizeSalesStatus(status);

  const styles = {
    connected:
      'bg-emerald-50 text-emerald-700 border border-emerald-200',
    rejected:
      'bg-rose-50 text-rose-700 border border-rose-200',
    hold:
      'bg-amber-50 text-amber-700 border border-amber-200',
    notConnected:
      'bg-slate-100 text-slate-700 border border-slate-200',
    pending:
      'bg-blue-50 text-blue-700 border border-blue-200',
    all:
      'bg-violet-50 text-violet-700 border border-violet-200',
  };

  return styles[normalized] || styles.pending;
};

const getApiStatusParam = (status) => {
  const normalized = normalizeSalesStatus(status || DEFAULT_SALES_STATUS);

  if (normalized === 'all') {
    return null;
  }

  const statusMap = {
    pending: 'Pending',
    connected: 'Complete',
    rejected: 'Reject',
    hold: 'Holding',
    notConnected: 'Not Connected',
  };

  return statusMap[normalized] || 'Pending';
};

const getLeadValue = (lead, keys, fallback = 'N/A') => {
  for (const key of keys) {
    if (lead?.[key] !== undefined && lead?.[key] !== null && lead?.[key] !== '') {
      return lead[key];
    }
  }

  return fallback;
};

const getCount = (...values) => {
  const value = values.find((item) => item !== undefined && item !== null && item !== '');
  const count = Number(value);
  return Number.isFinite(count) && count >= 0 ? count : 0;
};

const SalesManagment = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const target = useMemo(
    () => resolveSalesManagementTarget(location.pathname),
    [location.pathname]
  );

  const { campaignId, status, showCampaignPicker } = target;
  const normalizedStatus = normalizeSalesStatus(status);
  const showRemarks = normalizedStatus === 'connected';

  const [campaigns, setCampaigns] = useState([]);
  const [leads, setLeads] = useState([]);
  const [totalLeads, setTotalLeads] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [campaignLoading, setCampaignLoading] = useState(true);
  const [campaignError, setCampaignError] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);

  const fetchCampaigns = useCallback(async () => {
    setCampaignLoading(true);
    setCampaignError('');

    const token = Cookies.get('token');

    if (!token) {
      setCampaignError('Authentication token not found. Please log in again.');
      setCampaignLoading(false);
      return;
    }

    try {
      const response = await axios.get(`${API_URL}/campaigns/lead-summary/user`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const responseData = response.data;
      const campaignList = Array.isArray(responseData?.campaignWiseSummary)
        ? responseData.campaignWiseSummary
        : [];

      setCampaigns(
        campaignList.map((item) => {
          const statusCount = item.statusCount || item.statusCounts || {};
          const pending = getCount(
            item.pending,
            item.pendingLeads,
            item.pending_leads,
            statusCount.pending,
            statusCount.new,
            statusCount.newLeads
          );
          const complete = getCount(
            item.complete,
            item.completed,
            item.completeLeads,
            item.completedLeads,
            item.complete_leads,
            statusCount.complete,
            statusCount.completed
          );
          const rejected = getCount(
            item.rejected,
            item.rejectedLeads,
            item.rejected_leads,
            statusCount.rejected,
            statusCount.reject
          );
          const holding = getCount(
            item.holding,
            item.holdingLeads,
            item.holding_leads,
            statusCount.holding,
            statusCount.hold
          );
          const notConnected = getCount(
            item.notConnected,
            item.not_connected,
            item.notConnectedLeads,
            item.not_connected_leads,
            statusCount.notConnected,
            statusCount.not_connected
          );

          return {
            id: item._id ?? item.id ?? item.campaignId ?? item.campaign_id,
            name:
              item.title ??
              item.name ??
              item.campaignName ??
              item.campaign_name ??
              'Unnamed Campaign',
            pending,
            complete,
            rejected,
            holding,
            notConnected,
            totalLeads: getCount(
              item.totalLeads,
              item.total_leads,
              item.total,
              item.totalLead,
              pending + complete + rejected + holding + notConnected
            ),
          };
        })
      );
    } catch (err) {
      const message =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Failed to load campaigns.';

      setCampaignError(message);
      setCampaigns([]);
    } finally {
      setCampaignLoading(false);
    }
  }, []);

  const fetchLeads = useCallback(async (signal) => {
    if (!campaignId) return;

    setLoading(true);
    setError('');

    const token = Cookies.get('token');

    if (!token) {
      setError('Authentication token not found. Please log in again.');
      setLoading(false);
      return;
    }

    try {
      const apiStatus = getApiStatusParam(status);
      const params = { page, limit: PAGE_SIZE };
      if (apiStatus) params.status = apiStatus;

      const response = await axios.get(`${API_URL}/campaigns/${campaignId}/leads/my`, {
        params,
        signal,
        headers: { Authorization: `Bearer ${token}` },
      });

      const responseData = response.data;
      const pagination =
        responseData?.pagination ||
        responseData?.meta ||
        responseData?.data?.pagination ||
        responseData?.data?.meta ||
        {};
      let responseLeads = [];

      if (Array.isArray(responseData)) {
        responseLeads = responseData;
      } else if (Array.isArray(responseData?.leads)) {
        responseLeads = responseData.leads;
      } else if (Array.isArray(responseData?.data)) {
        responseLeads = responseData.data;
      } else if (Array.isArray(responseData?.data?.leads)) {
        responseLeads = responseData.data.leads;
      } else if (Array.isArray(responseData?.result)) {
        responseLeads = responseData.result;
      }

      const reportedTotal = Number(
        responseData?.total ??
        responseData?.data?.total ??
        responseData?.totalCount ??
        responseData?.data?.totalCount ??
        pagination.total ??
        pagination.totalItems ??
        responseLeads.length
      );
      const hasPaginationMetadata = Boolean(
        responseData?.total !== undefined ||
        responseData?.data?.total !== undefined ||
        responseData?.totalCount !== undefined ||
        pagination.total !== undefined ||
        pagination.totalItems !== undefined ||
        responseData?.totalPages !== undefined ||
        pagination.totalPages !== undefined ||
        pagination.pages !== undefined
      );
      const visibleLeads = hasPaginationMetadata
        ? responseLeads
        : responseLeads.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
      const sortedLeads = sortLeadsByLatestActivity(visibleLeads);
      const safeTotal = hasPaginationMetadata && Number.isFinite(reportedTotal)
        ? Math.max(reportedTotal, 0)
        : responseLeads.length;
      const reportedPages = Number(
        responseData?.totalPages ??
        responseData?.data?.totalPages ??
        pagination.totalPages ??
        pagination.pages ??
        Math.max(Math.ceil(safeTotal / PAGE_SIZE), 1)
      );
      const safePages = Number.isFinite(reportedPages)
        ? Math.max(reportedPages, 1)
        : Math.max(Math.ceil(safeTotal / PAGE_SIZE), 1);

      setLeads(sortedLeads);
      setTotalLeads(safeTotal);
      setTotalPages(safePages);
    } catch (err) {
      if (signal?.aborted) return;

      const message =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Failed to load campaign leads.';

      setError(message);
      setLeads([]);
      setTotalLeads(0);
      setTotalPages(1);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [campaignId, page, status]);

  useEffect(() => {
    if (showCampaignPicker || campaignId) {
      fetchCampaigns();
    }
  }, [campaignId, fetchCampaigns, showCampaignPicker]);

  useEffect(() => {
    if (showCampaignPicker) {
      setLeads([]);
      return;
    }

    if (!campaignId) {
      setLeads([]);
      setTotalLeads(0);
      setTotalPages(1);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    fetchLeads(controller.signal);

    return () => controller.abort();
  }, [campaignId, fetchLeads, showCampaignPicker]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const selectedCampaign = useMemo(() => {
    if (!campaignId || campaigns.length === 0) {
      return null;
    }

    return (
      campaigns.find((campaign) => (
        String(campaign.id) === String(campaignId) ||
        encodeURIComponent(String(campaign.id)) === String(campaignId)
      )) || null
    );
  }, [campaignId, campaigns]);

  const openStatusModal = (lead) => {
    setSelectedLead(lead);
    setError('');
    setIsModalOpen(true);
  };

  const closeStatusModal = () => {
    setIsModalOpen(false);
    setSelectedLead(null);
  };

  const displayedRange = totalLeads === 0
    ? 'No leads found'
    : `${(page - 1) * PAGE_SIZE + 1}-${Math.min(page * PAGE_SIZE, totalLeads)} of ${totalLeads}`;

  const goToPage = (nextPage) => {
    setPage(Math.min(Math.max(nextPage, 1), totalPages));
  };

  const openCampaign = (campaign) => {
    const campaignIdFromItem =
      campaign?.id ?? campaign?._id ?? campaign?.campaignId ?? campaign?.campaign_id;

    if (!campaignIdFromItem) {
      setError('Unable to open campaign: campaign id is missing.');
      return;
    }

    setPage(1);
    navigate(createSalesManagementRoute(campaignIdFromItem, DEFAULT_SALES_STATUS));
  };

  if (showCampaignPicker) {
    return (
      <main className="min-w-0">
        <div className="w-full">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Select Campaign
            </h1>
            <p className="text-xs text-slate-500">
              Choose a campaign to view the relevant sales leads.
            </p>
          </div>

          {!campaignLoading && campaignError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-red-700">
                    Unable to load campaigns
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-red-600">{campaignError}</p>
                </div>
                <button
                  type="button"
                  onClick={fetchCampaigns}
                  disabled={campaignLoading}
                  className="shrink-0 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {campaignLoading && (
            <div role="status" className="rounded-xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500">
              Loading campaigns...
            </div>
          )}

          {!campaignLoading && !campaignError && campaigns.length === 0 && (
            <div className="rounded-xl border border-gray-200 bg-white px-5 py-8 text-center shadow-sm">
              <h2 className="mt-4 text-base font-semibold text-gray-700">No campaigns found</h2>
              <p className="mt-1 text-sm text-gray-400">There are no campaigns available right now.</p>
            </div>
          )}

          {!campaignLoading && !campaignError && campaigns.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {campaigns.map((campaign) => (
                <button
                  key={campaign.id}
                  type="button"
                  onClick={() => openCampaign(campaign)}
                  className="group relative w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2"
                >
                  <div className="absolute left-0 right-0 top-0 h-[3px] bg-gradient-to-r from-teal-700 to-purple-600" />
                  <div className="p-3.5">
                    <h2 className="truncate pr-2 text-sm font-bold capitalize text-slate-900">
                      {campaign.name}
                    </h2>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-2xl font-bold leading-none text-teal-700">
                        {campaign.totalLeads ?? 0}
                      </span>
                        <span className="text-xs text-slate-400">Total Leads</span>
                    </div>
                    <div className="my-2.5 border-t border-gray-100" />
                    <div className="grid grid-cols-2 gap-1.5">
                      <StatusBox label="Pending" count={campaign.pending} className="border-sky-100 bg-sky-50 text-sky-700" />
                      <StatusBox label="Complete" count={campaign.complete} className="border-green-100 bg-green-50 text-green-700" />
                      <StatusBox label="Rejected" count={campaign.rejected} className="border-red-100 bg-red-50 text-red-700" />
                      <StatusBox label="Holding" count={campaign.holding} className="border-cyan-100 bg-cyan-50 text-cyan-700" />
                    </div>
                    <div className="mt-1.5">
                      <StatusBox label="Not Connected" count={campaign.notConnected} className="border-gray-100 bg-gray-50 text-gray-700" />
                    </div>
                    <div className="my-2.5 border-t border-gray-100" />
                    <div className="text-center text-xs font-medium text-slate-400 transition-colors group-hover:text-teal-700">
                      Click to view sales management
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-w-0">
      <div className="w-full space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h1 className="break-words text-xl font-bold capitalize tracking-tight text-slate-900">
              {selectedCampaign?.name || 'Campaign Sales'}
            </h1>
            <p className="text-xs text-slate-500">
              {status ? `Showing ${getStatusLabel(status)} leads` : 'Manage and update your campaign leads.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/sales-management')}
            className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 sm:w-auto"
          >
            Change Campaign
          </button>
        </div>

        {campaignError && (
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Campaign details could not be refreshed: {campaignError}
            <button type="button" onClick={fetchCampaigns} className="ml-2 font-semibold underline">
              Retry
            </button>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
          <div className="mb-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-2 px-1">
              <h2 className="text-sm font-bold text-slate-900">Lead Details</h2>
                <p className="text-xs text-slate-500">{displayedRange}</p>
            </div>

            <div className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-[var(--surface-alt)] p-0.5 sm:flex-wrap sm:justify-end sm:overflow-visible">
              {Object.entries(SALES_STATUS_LABELS).map(([statusKey, label]) => {
                const isActive = normalizeSalesStatus(status) === statusKey;

                return (
                  <button
                    key={statusKey}
                    type="button"
                    onClick={() => {
                      setPage(1);
                      navigate(createSalesManagementRoute(campaignId, statusKey));
                    }}
                    className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-white text-[var(--primary)] shadow-sm ring-1 ring-[var(--border)]'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {!loading && error && (
            <div className="mb-3 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <span className="font-bold">!</span>
              <div>
                <p className="font-semibold">Something went wrong</p>
                <p className="mt-0.5 text-xs">{error}</p>
              </div>
            </div>
          )}

          {loading && (
            <div className="app-table-card">
              <div className="overflow-x-auto">
                <table className="app-table min-w-full">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Pincode</th>
                      <th>Status</th>
                      {showRemarks && <th>Remark</th>}
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <TableSkeleton columns={showRemarks ? 7 : 6} />
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!loading && !error && leads.length === 0 && (
            <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-base text-gray-400">—</div>
              <p className="mt-2 text-sm font-semibold text-gray-600">No {getStatusLabel(status)} leads found</p>
              <p className="mt-1 text-xs text-gray-400">
                There are no {getStatusLabel(status).toLowerCase()} leads available for this campaign.
              </p>
            </div>
          )}

          {!loading && leads.length > 0 && (
            <div className="lead-table-scroll app-table-card">
              <div className="overflow-x-auto">
                <table className="lead-table app-table min-w-full">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Pincode</th>
                      <th>Status</th>
                      {showRemarks && <th>Remark</th>}
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>  

                  <tbody>
                    {leads.map((lead, index) => {
                      const activityDate = getLeadValue(lead, ['activityAt', 'lastActivityAt', 'statusUpdatedAt', 'assignedAt', 'updatedAt', 'createdAt'], '');
                      const leadStatus = getLeadValue(lead, ['status', 'leadStatus', 'state', 'lead_state'], 'pending');
                      const leadName = getLeadValue(lead, ['name', 'fullName', 'customerName', 'leadName']);
                      const leadPhone = getLeadValue(lead, ['phone', 'mobile', 'phoneNumber', 'contact']);
                      const leadPincode = getLeadValue(lead, ['pincode', 'pinCode', 'postalCode', 'zipCode']);
                      const leadRemark = getLeadRemark(lead);
                      const leadId = lead._id || lead.id || index;

                      return (
                        <tr key={leadId}>
                          <td data-label="Last activity" className="whitespace-nowrap text-gray-600">{formatDateTime(activityDate)}</td>
                          <td data-label="Name" className="whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-50 text-[0.7rem] font-bold text-red-600">
                                {String(leadName)
                                  .split(' ')
                                  .map((word) => word[0])
                                  .join('')
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </div>
                              <span className="font-semibold text-gray-800">{leadName}</span>
                            </div>
                          </td>
                          <td data-label="Phone" className="whitespace-nowrap text-gray-600">{leadPhone}</td>
                          <td data-label="Pincode" className="whitespace-nowrap text-gray-600">{leadPincode}</td>
                          <td data-label="Status" className="whitespace-nowrap">
                            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(leadStatus)}`}>
                              {getStatusLabel(leadStatus)}
                            </span>
                          </td>
                          {showRemarks && (
                            <td data-label="Remark" className="max-w-[18rem] text-gray-600">
                              <span
                                title={leadRemark || 'No remark provided'}
                                className="block truncate"
                              >
                                {leadRemark || '—'}
                              </span>
                            </td>
                          )}
                          <td data-label="Action" className="whitespace-nowrap text-right">
                            <button
                              type="button"
                              onClick={() => openStatusModal(lead)}
                              className="app-table-btn active:scale-[0.98]"
                            >
                              Update
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!loading && !error && totalLeads > 0 && (
            <div className="mt-2.5 flex flex-col gap-2 border-t border-slate-100 px-1 pt-2.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">Page {page} of {totalPages}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => goToPage(page - 1)}
                  disabled={page === 1}
                  aria-label="Previous page"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={17} />
                </button>
                <span className="min-w-16 text-center text-xs font-semibold text-slate-700" aria-live="polite">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => goToPage(page + 1)}
                  disabled={page === totalPages}
                  aria-label="Next page"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <LeadStatusUpdateModal
        isOpen={isModalOpen}
        lead={selectedLead}
        onClose={closeStatusModal}
        onUpdateSuccess={() => fetchLeads()}
        campaignId={campaignId}
      />
    </main>
  );
};

function StatusBox({ label, count, className }) {
  return (
    <div className={`rounded-md border px-2.5 py-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-semibold uppercase tracking-wide">{label}</span>
        <span className="text-sm font-bold">{count ?? 0}</span>
      </div>
    </div>
  );
}
export default SalesManagment;
