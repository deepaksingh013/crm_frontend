import React, { useMemo } from 'react'
import { useReport } from '../../hooks/useReport'
import { SelectInput } from './ReportUI'

// "All campaigns" + every campaign, for the report filter bars
const CampaignSelect = ({ value, onChange, label = 'Campaign', className = '' }) => {
  const { data, loading } = useReport('/campaigns')

  const options = useMemo(() => {
    const campaigns = Array.isArray(data?.campaigns) ? data.campaigns : []

    return [
      { value: '', label: loading ? 'Loading campaigns...' : 'All campaigns' },
      ...campaigns.map((campaign) => ({
        value: campaign._id,
        label: campaign.title || 'Untitled campaign',
      })),
    ]
  }, [data, loading])

  return <SelectInput label={label} value={value} onChange={onChange} options={options} className={className} />
}

export default CampaignSelect
