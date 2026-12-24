function escapeICSText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatLeadNotes(notes) {
  if (Array.isArray(notes)) {
    if (notes.length === 0) return 'None';
    return notes
      .slice(0, 5)
      .map((n) => (typeof n === 'string' ? n : n?.text || ''))
      .filter(Boolean)
      .join(' | ') || 'None';
  }
  return notes ? String(notes) : 'None';
}

export function generateICS(lead, startDate, durationMinutes = 30) {
  const start = new Date(startDate);
  const end = new Date(start.getTime() + durationMinutes * 60000);

  const formatDate = (date) => date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const dtStart = formatDate(start);
  const dtEnd = formatDate(end);
  const dtStamp = formatDate(new Date());
  const uid = `${Date.now()}-${lead.id}@tether.crm`;

  const descriptionLines = [
    'Lead Details:',
    `Name: ${lead.name || 'N/A'}`,
    `Email: ${lead.email || 'N/A'}`,
    `Phone: ${lead.phone || 'N/A'}`,
    `Company: ${lead.companyName || 'N/A'}`,
    `Service: ${lead.serviceType || 'N/A'}`,
    `Notes: ${formatLeadNotes(lead.notes)}`,
  ].join('\n');

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tether CRM//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeICSText(`Demo/Meeting with ${lead.name || 'Lead'}`)}`,
    `DESCRIPTION:${escapeICSText(descriptionLines)}`,
    'STATUS:CONFIRMED',
    'SEQUENCE:0',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const safeFileName = (lead.name || 'lead').trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `meeting_${safeFileName || 'lead'}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
