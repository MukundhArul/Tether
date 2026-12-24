/**
 * Lead Templates Management
 */

const key = scope => 'tether-crm:lead-templates:'+scope;

export const getLeadTemplates = (scope) => {
  try {
    const stored = window.localStorage.getItem(key(scope));
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
};

export const saveLeadTemplate = (templateName, templateData,scope) => {
  try {
    const templates = getLeadTemplates(scope);
    const existingIndex = templates.findIndex((t) => t.name === templateName);

    const template = {
      id: Date.now().toString(),
      name: templateName,
      createdAt: new Date().toISOString(),
      data: {
        source: templateData.source || 'Website',
        serviceType: templateData.serviceType || 'Cheque Manager',
        companyName: templateData.companyName || '',
      },
    };

    if (existingIndex !== -1) {
      templates[existingIndex] = template;
    } else {
      templates.push(template);
    }

    window.localStorage.setItem(key(scope), JSON.stringify(templates));
    return template;
  } catch (error) {
    console.error('Error saving template:', error);
    return null;
  }
};

export const deleteLeadTemplate = (templateId,scope) => {
  try {
    const templates = getLeadTemplates(scope);
    const filtered = templates.filter((t) => t.id !== templateId);
    window.localStorage.setItem(key(scope), JSON.stringify(filtered));
    return true;
  } catch (error) {
    console.error('Error deleting template:', error);
    return false;
  }
};

export const getLeadTemplate = (templateId,scope) => {
  const templates = getLeadTemplates(scope);
  return templates.find((t) => t.id === templateId);
};
