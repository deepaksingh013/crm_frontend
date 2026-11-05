import { useEffect, useState } from 'react';
import axios from 'axios';
import Cookies from 'js-cookie';
import { toast } from 'react-hot-toast';
import { Ban, CheckCircle2, Clock3, Loader2, Pencil, PhoneOff, X } from 'lucide-react';

const STATUS_OPTIONS = [
  {
    value: 'success',
    label: 'Complete',
    description: 'Customer is successfully converted',
    icon: CheckCircle2,
    iconClass: 'text-emerald-600',
    activeClass: 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-100',
  },
  {
    value: 'rejected',
    label: 'Reject',
    description: 'Lead has been rejected',
    icon: Ban,
    iconClass: 'text-rose-600',
    activeClass: 'border-rose-500 bg-rose-50 ring-2 ring-rose-100',
  },
  {
    value: 'hold',
    label: 'Holding',
    description: 'Follow up with customer later',
    icon: Clock3,
    iconClass: 'text-amber-600',
    activeClass: 'border-amber-500 bg-amber-50 ring-2 ring-amber-100',
  },
  {
    value: 'notConnected',
    label: 'Not Connected',
    description: 'Customer could not be contacted',
    icon: PhoneOff,
    iconClass: 'text-slate-600',
    activeClass: 'border-slate-500 bg-slate-50 ring-2 ring-slate-100',
  },
];

const STATUS_ALIASES = {
  success: [
    'success',
    'completed',
    'complete',
    'done',
    'converted',
  ],

  rejected: [
    'rejected',
    'reject',
    'declined',
    'failed',
  ],

  hold: [
    'hold',
    'holding',
    'onhold',
    'on_hold',
  ],

  notConnected: [
    'not_connected',
    'notconnected',
    'not connected',
    'not-connected',
    'notconnectedlead',
  ],
};

const API_STATUS_BY_VALUE = {
  success: 'Complete',
  rejected: 'Reject',
  hold: 'Holding',
  notConnected: 'Not Connected',
};

const NOT_CONNECTED_REASONS = [
  {
    value: 'Busy',
    label: 'Busy',
  },
  {
    value: 'Switched Off',
    label: 'Switched Off',
  },
  {
    value: 'No Answer',
    label: 'No Answer',
  },
  {
    value: 'Call Disconnected',
    label: 'Call Disconnected',
  },
  {
    value: 'Wrong Number',
    label: 'Wrong Number',
  },
  {
    value: 'Number Not Reachable',
    label: 'Number Not Reachable',
  },
  {
    value: 'Customer Asked to Call Later',
    label: 'Customer Asked to Call Later',
  },
  {
    value: 'Other',
    label: 'Other',
  },
];

const STATUS_FIELDS = {
  success: [
    {
      name: 'customerPhone',
      label: 'Mobile Number',
      placeholder: 'Mobile number',
      required: true,
      type: 'tel',
      readOnly: true,
    },
    {
      name: 'alternateNumber',
      label: 'Alternate Number',
      placeholder: 'Enter alternate number',
      type: 'tel',
      maxLength: 20,
    },
    {
      name: 'pincode',
      label: 'Pincode',
      placeholder: 'Enter pincode',
      type: 'text',
      maxLength: 6,
      inputMode: 'numeric',
    },
    {
      name: 'product',
      label: 'Product / Service',
      placeholder: 'Campaign name',
      type: 'text',
      readOnly: true,
    },
    {
      name: 'amount',
      label: 'Amount',
      placeholder: 'Enter amount',
      required: true,
      type: 'number',
      min: 0.01,
    },
    {
      name: 'address',
      label: 'Customer Address',
      placeholder: 'Enter customer address',
      type: 'textarea',
      rows: 2,
      fullWidth: true,
      maxLength: 500,
    },
  ],

  hold: [
    {
      name: 'holdDate',
      label: 'Follow-up / Hold Date',
      required: true,
      type: 'date',
      minToday: true,
    },
  ],

  rejected: [
    {
      name: 'reason',
      label: 'Rejection Reason',
      placeholder: 'Enter rejection reason...',
      required: true,
      type: 'textarea',
      rows: 3,
      maxLength: 500,
    },
  ],

  notConnected: [
    {
      name: 'reason',
      label: 'Reason',
      required: true,
      type: 'select',
      options: NOT_CONNECTED_REASONS,
      placeholder: 'Select reason',
    },
  ],
};
const LEAD_FIELD_MAP = {
  customerName: [
    'name',
    'fullName',
    'customerName',
    'leadName',
  ],

  customerPhone: [
    'phone',
    'mobile',
    'phoneNumber',
    'contact',
  ],

  alternateNumber: [
    'alternateNumber',
    'alternate_number',
    'alternatePhone',
  ],

  pincode: [
    'pincode',
    'pinCode',
    'postalCode',
    'zipCode',
  ],

  address: [
    'address',
    'customerAddress',
    'location',
  ],

  product: [
    'product',
    'productName',
    'service',
  ],

  amount: [
    'amount',
    'saleAmount',
    'dealAmount',
  ],

  holdDate: [
    'holdDate',
    'holdUntil',
    'followUpDate',
  ],

  reason: [
    'reason',
    'rejectionReason',
    'notConnectedReason',
  ],

  remark: [
    'remark',
    'remarks',
    'comment',
    'comments',
  ],
};

const INITIAL_FORM = {
  customerName: '',
  customerPhone: '',
  alternateNumber: '',
  pincode: '',
  address: '',
  product: '',
  amount: '',
  holdDate: '',
  reason: '',
  remark: '',
};

const getLeadValue = (
  lead,
  keys = [],
  fallback = ''
) => {
  for (const key of keys) {
    const value = lead?.[key];

    if (
      value !== undefined &&
      value !== null &&
      value !== ''
    ) {
      return value;
    }
  }

  return fallback;
};

const getLeadId = (lead) => {
  if (!lead) return null;

  const id = getLeadValue(
    lead,
    [
      '_id',
      'id',
      'leadId',
      'lead_id',
    ]
  );

  if (id) return id;

  if (
    lead.lead &&
    (lead.lead._id || lead.lead.id)
  ) {
    return (
      lead.lead._id ||
      lead.lead.id
    );
  }

  return null;
};

const getCampaignId = (lead) => {
  if (!lead) return null;

  const direct = getLeadValue(
    lead,
    [
      'campaignId',
      'campaign_id',
      'campaign',
    ]
  );

  if (direct) {
    if (
      typeof direct === 'object'
    ) {
      return (
        direct._id ||
        direct.id ||
        null
      );
    }

    return direct;
  }

  if (
    lead.campaign &&
    (
      lead.campaign._id ||
      lead.campaign.id
    )
  ) {
    return (
      lead.campaign._id ||
      lead.campaign.id
    );
  }

  return null;
};

const getCampaignName = (lead) => {
  const campaign = lead?.campaign;

  if (
    campaign &&
    typeof campaign === 'object'
  ) {
    return (
      campaign.name ||
      campaign.title ||
      ''
    );
  }

  return lead?.campaignName || '';
};

const getToday = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();

  return new Date(
    date.getTime() -
      offset * 60 * 1000
  )
    .toISOString()
    .split('T')[0];
};

const normalizeStatus = (value) => {
  const normalized = String(
    value ?? ''
  )
    .toLowerCase()
    .trim()
    .replace(/[\s_-]+/g, '');

  if (!normalized) {
    return 'pending';
  }

  const found = Object.entries(
    STATUS_ALIASES
  ).find(
    ([, aliases]) =>
      aliases.some((alias) => alias.replace(/[\s_-]+/g, '') === normalized)
  );

  return (
    found?.[0] ||
    normalized
  );
};

const formatLeadId = (lead) =>
  String(
    getLeadValue(
      lead,
      [
        'leadId',
        'id',
        '_id',
      ],
      'N/A'
    )
  );

const getInitials = (name) => {
  if (!name) return 'LD';

  const initials = String(name)
    .split(/\s+/)
    .filter(Boolean)
    .map(
      (word) => word[0]
    )
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return initials || 'LD';
};

const getToken = (authToken) => {
  if (authToken) {
    return authToken;
  }

  return Cookies.get('token') || null;
};

const getInitialForm = (lead) => {
  return Object.keys(
    INITIAL_FORM
  ).reduce(
    (form, field) => {
      form[field] =
        getLeadValue(
          lead,
          LEAD_FIELD_MAP[field] ||
            [],
          ''
        );

      return form;
    },
    {
      ...INITIAL_FORM,
    }
  );
};

const validateForm = (status, form) => {
  const errors = {};
  const customerName = String(form.customerName ?? '').trim();
  const customerPhone = String(form.customerPhone ?? '').trim();
  const alternateNumber = String(form.alternateNumber ?? '').trim();
  const pincode = String(form.pincode ?? '').trim();
  const amount = String(form.amount ?? '').trim();
  const reason = String(form.reason ?? '').trim();
  const remark = String(form.remark ?? '').trim();

  if (!status) errors.status = 'Please select a status.';

  if (!customerName) {
    errors.customerName = 'Customer name is required.';
  } else if (customerName.length > 100) {
    errors.customerName = 'Customer name must be 100 characters or fewer.';
  } else if (!/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u.test(customerName)) {
    errors.customerName = 'Use letters, spaces, apostrophes, periods, or hyphens only.';
  }

  if (status === 'success') {
    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (!customerPhone) {
      errors.customerPhone = 'Mobile number is required.';
    } else if (!/^[+\d\s().-]+$/.test(customerPhone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
      errors.customerPhone = 'Enter a valid phone number with 7 to 15 digits.';
    }

    if (alternateNumber) {
      const alternateDigits = alternateNumber.replace(/\D/g, '');
      if (!/^[+\d\s().-]+$/.test(alternateNumber) || alternateDigits.length < 7 || alternateDigits.length > 15) {
        errors.alternateNumber = 'Enter a valid phone number with 7 to 15 digits.';
      } else if (alternateDigits === phoneDigits) {
        errors.alternateNumber = 'Alternate number must differ from the mobile number.';
      }
    }

    if (pincode && !/^\d{6}$/.test(pincode)) {
      errors.pincode = 'Pincode must contain exactly 6 digits.';
    }

    const amountValue = Number(amount);
    if (!amount) {
      errors.amount = 'Amount is required.';
    } else if (!Number.isFinite(amountValue) || amountValue <= 0) {
      errors.amount = 'Enter an amount greater than zero.';
    } else if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
      errors.amount = 'Enter a valid amount with no more than 2 decimal places.';
    }
  }

  if (status === 'hold') {
    if (!form.holdDate) {
      errors.holdDate = 'Follow-up date is required.';
    } else if (form.holdDate < getToday()) {
      errors.holdDate = 'Follow-up date cannot be in the past.';
    }
  }

  if (status === 'rejected') {
    if (!reason) errors.reason = 'Rejection reason is required.';
    else if (reason.length < 3 || reason.length > 500) errors.reason = 'Enter a reason between 3 and 500 characters.';
  }

  if (status === 'notConnected' && !reason) {
    errors.reason = 'Select a reason.';
  }

  if (remark && remark.length > 500) {
    errors.remark = 'Remark must be 500 characters or fewer.';
  }

  if (String(form.address ?? '').trim().length > 500) {
    errors.address = 'Address must be 500 characters or fewer.';
  }

  return errors;
};

const buildPayload = (
  lead,
  form,
  statusOption
) => {
  const payload = {
    ...lead,

    name: String(
      form.customerName ?? ''
    ).trim(),

    mobile: String(
      form.customerPhone ?? ''
    ).trim(),

    alternateNumber:
      String(
        form.alternateNumber ?? ''
      ).trim() || null,

    pincode:
      String(
        form.pincode ?? ''
      ).trim() || null,

    address:
      String(
        form.address ?? ''
      ).trim() || null,

    status:
      API_STATUS_BY_VALUE[
        statusOption.value
      ] || statusOption.label,

    reason: String(
      form.reason ?? ''
    ).trim(),
  };

  if (
    statusOption.value ===
    'hold'
  ) {
    payload.holdDate =
      form.holdDate || null;
  } else {
    payload.holdDate = null;
  }

  payload.product =
    String(
      form.product ?? ''
    ).trim() || null;

  payload.amount =
    String(
      form.amount ?? ''
    ).trim() || null;

  payload.remark =
    String(
      form.remark ?? ''
    ).trim() || null;

  return payload;
};

const LeadStatusUpdateModal = ({
  isOpen,
  lead,
  onClose,
  onUpdateSuccess,
  isUpdating: externalUpdating = false,
  campaignId,
  authToken,
  apiUrl = process.env.REACT_APP_API_URL,
}) => {
  const [
    selectedStatus,
    setSelectedStatus,
  ] = useState('success');

  const [
    form,
    setForm,
  ] = useState(INITIAL_FORM);

  const [fieldErrors, setFieldErrors] = useState({});

  const [
    internalUpdating,
    setInternalUpdating,
  ] = useState(false);

  const isUpdating =
    externalUpdating ||
    internalUpdating;

  const selectedOption = STATUS_OPTIONS.find(
    (option) => option.value === selectedStatus
  ) || STATUS_OPTIONS[0];
  const name = String(form.customerName ?? '').trim();

  const dynamicFields = STATUS_FIELDS[selectedStatus] || [];

  useEffect(() => {
    if (
      !isOpen ||
      !lead
    ) {
      return;
    }

    const currentStatus =
      normalizeStatus(
        getLeadValue(
          lead,
          [
            'status',
            'leadStatus',
            'state',
            'lead_state',
          ]
        )
      );

    setSelectedStatus(
      STATUS_OPTIONS.some(
        (option) =>
          option.value ===
          currentStatus
      )
        ? currentStatus
        : 'success'
    );

    setForm({
      ...getInitialForm(lead),
      product:
        getCampaignName(lead),
    });
    setFieldErrors({});
  }, [
    lead,
    isOpen,
  ]);
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (
      event
    ) => {
      if (
        event.key === 'Escape' &&
        !isUpdating
      ) {
        onClose?.();
      }
    };

    window.addEventListener(
      'keydown',
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        'keydown',
        handleKeyDown
      );
    };
  }, [
    isOpen,
    isUpdating,
    onClose,
  ]);

  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow =
      document.body.style
        .overflow;

    document.body.style.overflow =
      'hidden';

    return () => {
      document.body.style.overflow =
        originalOverflow;
    };
  }, [isOpen]);

  const updateField = (
    field,
    value
  ) => {
    setForm(
      (previous) => ({
        ...previous,
        [field]: value,
      })
    );
    setFieldErrors((previous) => {
      if (!previous[field]) return previous
      const next = { ...previous }
      delete next[field]
      return next
    })
  };

  const handleStatusChange = (
    status
  ) => {
    setSelectedStatus(
      status
    );
    setFieldErrors({});

    setForm(
      (previous) => ({
        ...previous,

        reason:
          status ===
            'rejected' ||
          status ===
            'notConnected'
            ? previous.reason
            : '',

        holdDate:
          status === 'hold'
            ? previous.holdDate
            : '',
      })
    );
  };

  const handleClose = () => {
    if (isUpdating) return;

    onClose?.();
  };
  const handleSubmit =
    async () => {
      if (isUpdating) return;

      const validationErrors = validateForm(selectedStatus, form);
      setFieldErrors(validationErrors);
      const firstValidationError = Object.values(validationErrors)[0];

      if (firstValidationError) {
        toast.error(firstValidationError);
        return;
      }

      if (!lead) {
        toast.error(
          'Lead information is missing.'
        );
        return;
      }

      const leadId =
        getLeadId(lead);

      if (!leadId) {
        toast.error(
          'Unable to determine lead id.'
        );
        return;
      }

      const finalCampaignId =
        campaignId ||
        getCampaignId(lead);

      if (!finalCampaignId) {
        toast.error(
          'Unable to determine campaign id.'
        );
        return;
      }

      const token =
        getToken(authToken);

      if (!token) {
        toast.error(
          'Authentication token is missing.'
        );
        return;
      }

      const baseUrl =
        String(
          apiUrl || ''
        ).replace(
          /\/$/,
          ''
        );

      if (!baseUrl) {
        toast.error('API URL is not configured.');
        return;
      }

      const payload =
        buildPayload(
          lead,
          form,
          selectedOption
        );

      const url = `${baseUrl}/campaigns/${finalCampaignId}/leads/${leadId}`;

      try {
        setInternalUpdating(
          true
        );

        const response =
          await axios.patch(
            url,
            payload,
            {
              headers: {
                'Content-Type':
                  'application/json',
                Authorization:
                  `Bearer ${token}`,
              },
              timeout: 20000,
            }
          );

        const data = response?.data || {};
        onUpdateSuccess?.( data );
        toast.success( 'Lead updated successfully');
        onClose?.();
      } catch (error) {
        const message =
          error?.response
            ?.data?.message ||
          error?.response
            ?.data?.error ||
          'Unable to update lead.';
        toast.error( message );
      } finally {
        setInternalUpdating(
          false
        );
      }
    };

  if (
    !isOpen ||
    !lead
  ) {
    return null;
  }

  const SelectedIcon = selectedOption.icon;

  return (
    <div
      className="
        fixed inset-0 z-[9999]
        flex items-center justify-center
        bg-slate-950/55
        p-3
        backdrop-blur-[3px]
        sm:p-5
      "
      onMouseDown={(event) => {
        if (
          event.target ===
            event.currentTarget &&
          !isUpdating
        ) {
          handleClose();
        }
      }}
    >
    
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-status-modal-title"
        className="relative flex h-[calc(100vh-24px)] max-h-[900px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 sm:h-[calc(100vh-40px)] sm:rounded-3xl"
        onMouseDown={(event) =>
          event.stopPropagation()
        }
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 bg-white px-5 py-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-sm font-bold text-white shadow-sm">
              {getInitials(name)}
            </div>

            <div className="min-w-0">
              <h2 id="lead-status-modal-title" className="truncate text-base font-bold text-gray-800 sm:text-lg">
                {name || 'Lead'}
              </h2>

              <p className="mt-0.5 truncate text-xs text-gray-400">
                Lead ID:{' '}
                <span className="font-medium text-gray-500">
                  #{formatLeadId(lead)}
                </span>
              </p>
            </div>
          </div>

          <button type="button" onClick={handleClose} disabled={isUpdating} aria-label="Close modal" className=" ml-4 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-500 transition-all hover:border-gray-300 hover:bg-gray-50 hover:text-gray-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="shrink-0 border-b border-gray-100 bg-white px-5 pt-3 sm:px-7">
          <div className="inline-flex items-center gap-2 border-b-2 border-indigo-500 pb-3">
            <Pencil className="h-3.5 w-3.5 text-indigo-600" />
            <span className="text-sm font-semibold text-indigo-600">
              Update Lead
            </span>
          </div>
        </div>
        <div className=" min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white">
          <div className="px-5 py-5 sm:px-7 sm:py-6">
            <div>
              <p className="mb-3 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">
                Select Status
              </p>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {STATUS_OPTIONS.map(
                  (option) => {
                    const selected =
                      selectedStatus ===
                      option.value;

                    const Icon =
                      option.icon;

                    return (
                      <button
                        key={
                          option.value
                        }
                        type="button"
                        disabled={
                          isUpdating
                        }
                        aria-pressed={selected}
                        onClick={() =>
                          handleStatusChange(
                            option.value
                          )
                        }
                        className={` group rounded-2xl border p-3.5 text-center transition-all duration-200
                          ${
                            selected
                              ? option.activeClass
                              : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
                          }

                          disabled:cursor-not-allowed
                          disabled:opacity-60
                        `}
                      >
                        <div className="flex flex-col items-center">
                          <div
                            className={` mb-2 flex h-8 w-8 items-center justify-center rounded-lg
                              ${
                                selected
                                  ? 'bg-white shadow-sm'
                                  : 'bg-gray-50'
                              }
                            `}
                          >
                            <Icon
                              className={`
                                h-4.5 w-4.5
                                ${option.iconClass}
                              `}
                              strokeWidth={
                                2.4
                              }
                            />
                          </div>
                          <span className="text-xs font-bold text-gray-700">
                            {
                              option.label
                            }
                          </span>
                          <span className="mt-1 hidden text-[10px] leading-4 text-gray-400 sm:block">
                            {
                              option.description
                            }
                          </span>
                        </div>
                      </button>
                    );
                  }
                )}
              </div>
              {fieldErrors.status && (
                <p role="alert" className="mt-2 text-sm font-medium text-rose-600">
                  {fieldErrors.status}
                </p>
              )}
            </div>

            <div className="mt-6 rounded-2xl border border-gray-100 bg-gray-50/70 p-4 sm:p-5">
              <div className="mb-5 flex items-center gap-3">
                <div
                  className={` flex h-10 w-10 shrink-0 items-center justify-center rounded-xl
                    ${
                      selectedStatus ===
                      'success'
                        ? 'bg-emerald-100 text-emerald-600'
                        : selectedStatus ===
                            'rejected'
                          ? 'bg-rose-100 text-rose-600'
                          : selectedStatus ===
                              'hold'
                            ? 'bg-amber-100 text-amber-600'
                            : 'bg-slate-200 text-slate-600'
                    }
                  `}
                >
                  <SelectedIcon className="h-5 w-5" strokeWidth={2.4}/>
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-gray-800">
                    {
                      selectedOption.label
                    }
                  </h3>
                  <p className="text-xs text-gray-400">
                    {
                      selectedOption.description
                    }
                  </p>
                </div>
              </div>

              <div className="mb-5">
                <FormField
                  label="Customer Name"
                  value={form.customerName}
                  onChange={(value) => updateField('customerName', value)}
                  required
                  placeholder="Enter customer name"
                  maxLength={100}
                  error={fieldErrors.customerName}
                  disabled={isUpdating}
                />
              </div>

              {dynamicFields.length >
                0 && (
                <div>
                  <div className="mb-4">
                    <h4 className="text-sm font-bold text-gray-700">
                      {getStatusSectionTitle(
                        selectedStatus
                      )}
                    </h4>
                    <p className="mt-1 text-xs text-gray-400">
                      {getStatusSectionDescription(
                        selectedStatus
                      )}
                    </p>
                  </div>
                  <DynamicFields
                    fields={
                      dynamicFields
                    }
                    form={form}
                    errors={fieldErrors}
                    onChange={
                      updateField
                    }
                    disabled={
                      isUpdating
                    }
                  />
                </div>
              )}

              <div className="mt-5 border-t border-gray-200 pt-5">
                <FormTextarea
                  label="Remark (optional)"
                  value={
                    form.remark
                  }
                  onChange={(
                    value
                  ) =>
                    updateField(
                      'remark',
                      value
                    )
                  }
                  placeholder="Enter remark..."
                  maxLength={500}
                  error={fieldErrors.remark}
                  disabled={
                    isUpdating
                  }
                  rows={3}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t border-gray-100 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div className="text-xs text-gray-400">
            <span className="font-medium text-gray-500">
              Selected:
            </span>{' '}
            <span className="font-semibold text-gray-600">
              {
                selectedOption.label
              }
            </span>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={
                handleClose
              }
              disabled={
                isUpdating
              }
              className=" inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-semibold text-gray-600 transition-all hover:border-gray-300 hover:bg-gray-50 hover:text-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={
                handleSubmit
              }
              disabled={
                isUpdating
              }
              className=" inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:bg-emerald-700 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60">
              {isUpdating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                <>
                  <CheckCircle2
                    className="h-4 w-4"
                    strokeWidth={2.5}
                  />
                  Update Lead
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const DynamicFields = ({
  fields,
  form,
  errors,
  onChange,
  disabled,
}) => {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {fields.map((field) => {
        const commonProps = {
          label: field.label,
          value: form[field.name],
          onChange: (value) => onChange(field.name, value),
          required: field.required,
          error: errors[field.name],
          placeholder: field.placeholder,
          readOnly: field.readOnly,
          disabled,
        };

        if (field.type === 'select') {
          return (
            <FormSelect
              key={field.name}
              {...commonProps}
              options={field.options || []}
            />
          );
        }

        if (field.type === 'textarea') {
          return (
            <div
              key={field.name}
              className={field.fullWidth ? 'md:col-span-2' : ''}
            >
              <FormTextarea
                {...commonProps}
                rows={field.rows || 3}
                maxLength={field.maxLength}
              />
            </div>
          );
        }

        return (
          <FormField
            key={field.name}
            {...commonProps}
            type={field.type || 'text'}
            min={field.minToday ? getToday() : field.min}
            maxLength={field.maxLength}
            inputMode={field.inputMode || (field.type === 'tel' ? 'tel' : undefined)}
          />
        );
      })}
    </div>
  );
};

const FormSelect = ({
  label,
  value,
  onChange,
  required = false,
  placeholder =
    'Select an option',
  disabled = false,
  options = [],
  error,
}) => {
  return (
    <div>

      <label className="mb-1.5 block text-xs font-bold text-gray-600">
        {label}

        {required && (
          <span className="ml-1 text-rose-500">
            *
          </span>
        )}
      </label>

      <select
        value={
          value ?? ''
        }
        onChange={(
          event
        ) =>
          onChange(
            event.target
              .value
          )
        }
        disabled={
          disabled
        }
        required={required}
        aria-invalid={Boolean(error)}
        className={`h-10 w-full rounded-xl border bg-white px-3 text-sm text-gray-700 outline-none transition focus:ring-2 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 ${
          error
            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
            : 'border-gray-200 focus:border-indigo-400 focus:ring-indigo-100'
        }`}>
        <option value="">
          {
            placeholder
          }
        </option>

        {options.map(
          (
            option
          ) => (
            <option
              key={
                option.value
              }
              value={
                option.value
              }
            >
              {
                option.label
              }
            </option>
          )
        )}

      </select>

      {error && <p role="alert" className="mt-1 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
};

const getStatusSectionTitle = (
  status
) => {
  const titles = {
    success:
      'Customer Information',
    hold:
      'Follow-up Details',
    rejected:
      'Rejection Details',
    notConnected:
      'Contact Details',
  };

  return (
    titles[status] ||
    'Status Details'
  );
};

const getStatusSectionDescription = (
  status
) => {
  const descriptions = {
    success:
      'Confirm the customer details before marking this lead as complete.',

    hold:
      'Select when you want to follow up with this customer.',

    rejected:
      'Please provide a reason for rejecting this lead.',

    notConnected:
      'Tell us why the customer could not be connected.',
  };

  return (
    descriptions[status] ||
    'Provide the required information for this status.'
  );
};
const FormField = ({
  label,
  value,
  onChange,
  required = false,
  placeholder = '',
  disabled = false,
  readOnly = false,
  type = 'text',
  min,
  maxLength,
  inputMode,
  error,
}) => {
  return (
    <div>

      <label className="mb-1.5 block text-xs font-bold text-gray-600">
        {label}

        {required && (
          <span className="ml-1 text-rose-500">
            *
          </span>
        )}
      </label>

      <input
        type={type}
        min={min}
        maxLength={type === 'number' ? undefined : maxLength}
        step={type === 'number' ? '0.01' : undefined}
        inputMode={inputMode}
        required={required}
        aria-invalid={Boolean(error)}
        value={
          value ?? ''
        }
        onChange={(
          event
        ) =>
          onChange(
            event.target
              .value
          )
        }
        placeholder={
          placeholder
        }
        disabled={
          disabled
        }
        readOnly={
          readOnly
        }
        className={`input-field h-10 w-full !rounded-xl !bg-white !px-3 !py-2 text-sm !text-gray-700 placeholder:!text-gray-300 read-only:!cursor-default read-only:!bg-gray-100 disabled:!cursor-not-allowed disabled:!bg-gray-100 disabled:!text-gray-400 ${
          error
            ? '!border-rose-400 focus:!border-rose-500 focus:!ring-rose-100'
            : 'focus:!border-indigo-400 focus:!ring-indigo-100'
        }`}
      />

      {error && <p role="alert" className="mt-1 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
};

const FormTextarea = ({
  label,
  value,
  onChange,
  required = false,
  placeholder = '',
  disabled = false,
  readOnly = false,
  rows = 3,
  maxLength,
  error,
}) => {
  return (
    <div>

      <label className="mb-1.5 block text-xs font-bold text-gray-600">
        {label}

        {required && (
          <span className="ml-1 text-rose-500">
            *
          </span>
        )}
      </label>

      <textarea
        value={
          value ?? ''
        }
        onChange={(
          event
        ) =>
          onChange(
            event.target
              .value
          )
        }
        placeholder={
          placeholder
        }
        rows={rows}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        required={required}
        disabled={
          disabled
        }
        readOnly={
          readOnly
        }
        className={`
          input-field
          w-full
          resize-none
          !rounded-xl
          !bg-white
          !px-3
          !py-2.5
          text-sm
          !text-gray-700
          placeholder:!text-gray-300
          read-only:!cursor-default
          read-only:!bg-gray-100
          disabled:!cursor-not-allowed
          disabled:!bg-gray-100
          disabled:!text-gray-400
          ${
            error
              ? '!border-rose-400 focus:!border-rose-500 focus:!ring-rose-100'
              : 'focus:!border-indigo-400 focus:!ring-2 focus:!ring-indigo-100'
          }
        `}
      />

      {error && <p role="alert" className="mt-1 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
};
export default LeadStatusUpdateModal;
