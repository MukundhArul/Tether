// Mock data for leads - Tether CRM B2B Services
export const mockLeads = [
  {
    id: 1,
    name: "Rajesh Kumar",
    email: "demo1@example.test",
    phone: "+1 202 555 100",
    source: "Facebook",
    status: "New",
    leadScore: 9,
    serviceType: "Cheque Manager",
    companyName: "Acme Manufacturing Pvt Ltd",
    dateAdded: "2024-03-06 10:30 AM",
    assignedTo: "Priya Sharma",
    revenue: 15000,
    timeline: [
      { date: "2024-03-06 10:30 AM", action: "Lead Created", note: "Manufacturing firm, needs cheque tracking solution" }
    ]
  },
  {
    id: 2,
    name: "Priya Menon",
    email: "demo2@example.test",
    phone: "+1 202 555 101",
    source: "Google Ads",
    status: "Contacted",
    leadScore: 8,
    serviceType: "GST Invoice Manager",
    companyName: "Bright Retail Pvt Ltd",
    dateAdded: "2024-03-06 09:15 AM",
    assignedTo: "Amit Patel",
    revenue: 12000,
    timeline: [
      { date: "2024-03-06 09:15 AM", action: "Lead Created", note: "E-commerce startup looking for GST automation" },
      { date: "2024-03-06 11:00 AM", action: "First Call Made", note: "Very interested, wants to schedule demo", duration: "8 min" }
    ]
  },
  {
    id: 3,
    name: "Vikram Singh",
    email: "demo3@example.test",
    phone: "+1 202 555 102",
    source: "Website",
    status: "Demo/Help Scheduled",
    leadScore: 10,
    serviceType: "Cheque Manager",
    companyName: "Global Exports Ltd",
    dateAdded: "2024-03-05 03:20 PM",
    assignedTo: "Priya Sharma",
    revenue: 28000,
    timeline: [
      { date: "2024-03-05 03:20 PM", action: "Lead Created", note: "Large export company with high transaction volume" },
      { date: "2024-03-05 04:00 PM", action: "Called", note: "Interested, wants to see live demo", duration: "12 min" },
      { date: "2024-03-06 10:00 AM", action: "Demo/Help Scheduled", note: "Wednesday 2 PM - Full system walkthrough" }
    ]
  },
  {
    id: 4,
    name: "Anita Desai",
    email: "demo4@example.test",
    phone: "+1 202 555 103",
    source: "Twitter",
    status: "Contacted",
    leadScore: 7,
    serviceType: "Freelancing",
    companyName: "Freelance Studio",
    dateAdded: "2024-03-05 02:45 PM",
    assignedTo: "Rahul Verma",
    revenue: 5000,
    timeline: [
      { date: "2024-03-05 02:45 PM", action: "Lead Created", note: "Individual freelancer wanting payment management" },
      { date: "2024-03-05 05:30 PM", action: "Called", note: "Needs time to review pricing", duration: "5 min" }
    ]
  },
  {
    id: 5,
    name: "Suresh Iyer",
    email: "demo5@example.test",
    phone: "+1 202 555 104",
    source: "Facebook",
    status: "Negotiating",
    leadScore: 9,
    serviceType: "GST Invoice Manager",
    companyName: "TradeCo Pvt Ltd",
    dateAdded: "2024-03-04 11:00 AM",
    assignedTo: "Amit Patel",
    revenue: 35000,
    timeline: [
      { date: "2024-03-04 11:00 AM", action: "Lead Created", note: "Mid-size trading company comparing multiple vendors" },
      { date: "2024-03-04 02:00 PM", action: "Called", note: "Interested in enterprise plan", duration: "10 min" },
      { date: "2024-03-05 10:00 AM", action: "Demo/Help Scheduled", note: "Attended demo, very positive feedback" },
      { date: "2024-03-06 09:00 AM", action: "Negotiation Started", note: "Requested 10% discount on annual billing" }
    ]
  },
  {
    id: 6,
    name: "Meera Krishnan",
    email: "demo6@example.test",
    phone: "+1 202 555 105",
    source: "Google Ads",
    status: "Bought",
    leadScore: 10,
    serviceType: "Cheque Manager",
    companyName: "FinServ Solutions",
    dateAdded: "2024-03-02 10:00 AM",
    assignedTo: "Priya Sharma",
    revenue: 45000,
    timeline: [
      { date: "2024-03-02 10:00 AM", action: "Lead Created", note: "Financial services firm with high volume cheque processing" },
      { date: "2024-03-02 02:00 PM", action: "Called", note: "Immediate interest, ready to move forward", duration: "15 min" },
      { date: "2024-03-03 11:00 AM", action: "Demo/Help Scheduled", note: "Watched live demo, no questions" },
      { date: "2024-03-04 09:00 AM", action: "Deal Closed", note: "Signed annual contract, 3 users active" }
    ]
  },
  {
    id: 7,
    name: "Rohit Patel",
    email: "demo7@example.test",
    phone: "+1 202 555 106",
    source: "Referral",
    status: "New",
    leadScore: 8,
    serviceType: "Freelancing",
    companyName: "Small Agency",
    dateAdded: "2024-03-06 02:15 PM",
    assignedTo: "Rahul Verma",
    revenue: 8000,
    timeline: [
      { date: "2024-03-06 02:15 PM", action: "Lead Created", note: "Agency owner referred by existing customer" }
    ]
  },
  {
    id: 8,
    name: "Neha Gupta",
    email: "demo8@example.test",
    phone: "+1 202 555 107",
    source: "LinkedIn",
    status: "Contacted",
    leadScore: 6,
    serviceType: "GST Invoice Manager",
    companyName: "Retail Chain Co",
    dateAdded: "2024-03-05 04:30 PM",
    assignedTo: "Priya Sharma",
    revenue: 18000,
    timeline: [
      { date: "2024-03-05 04:30 PM", action: "Lead Created", note: "Retail chain with 5 branches" },
      { date: "2024-03-06 10:00 AM", action: "Called", note: "Asked for detailed feature list", duration: "7 min" }
    ]
  },
  {
    id: 9,
    name: "Arjun Nair",
    email: "demo9@example.test",
    phone: "+1 202 555 108",
    source: "Website",
    status: "Demo/Help Scheduled",
    leadScore: 9,
    serviceType: "Cheque Manager",
    companyName: "Banking Partner Ltd",
    dateAdded: "2024-03-04 05:00 PM",
    assignedTo: "Amit Patel",
    revenue: 32000,
    timeline: [
      { date: "2024-03-04 05:00 PM", action: "Lead Created", note: "Bank partner looking for embedded solution" },
      { date: "2024-03-04 06:30 PM", action: "Called", note: "Looking for API integration capability", duration: "11 min" },
      { date: "2024-03-06 03:00 PM", action: "Demo/Help Scheduled", note: "Thursday 4 PM - API & integration features" }
    ]
  },
  {
    id: 10,
    name: "Divya Sharma",
    email: "demo10@example.test",
    phone: "+1 202 555 109",
    source: "Facebook",
    status: "New",
    leadScore: 5,
    serviceType: "Freelancing",
    companyName: "Content Creators Hub",
    dateAdded: "2024-03-06 11:45 AM",
    assignedTo: "Rahul Verma",
    revenue: 6000,
    timeline: [
      { date: "2024-03-06 11:45 AM", action: "Lead Created", note: "Freelance writer group looking for payment solution" }
    ]
  },
  {
    id: 11,
    name: "Karan Singh",
    email: "demo11@example.test",
    phone: "+1 202 555 110",
    source: "Google Ads",
    status: "Negotiating",
    leadScore: 8,
    serviceType: "Cheque Manager",
    companyName: "PE Portfolio Co",
    dateAdded: "2024-03-03 09:00 AM",
    assignedTo: "Priya Sharma",
    revenue: 50000,
    timeline: [
      { date: "2024-03-03 09:00 AM", action: "Lead Created", note: "Private equity firm with portfolio companies" },
      { date: "2024-03-03 02:00 PM", action: "Called", note: "Impressed with features, wants custom pricing", duration: "14 min" },
      { date: "2024-03-04 11:00 AM", action: "Demo/Help Scheduled", note: "Attended full demo with CFO" },
      { date: "2024-03-05 10:00 AM", action: "Negotiation Started", note: "Requested volume discount for 5 licenses" }
    ]
  },
  {
    id: 12,
    name: "Sanjana Iyer",
    email: "demo12@example.test",
    phone: "+1 202 555 111",
    source: "Referral",
    status: "Lost",
    leadScore: 4,
    serviceType: "GST Invoice Manager",
    companyName: "Small Online Shop",
    dateAdded: "2024-03-01 02:00 PM",
    assignedTo: "Amit Patel",
    revenue: 8000,
    timeline: [
      { date: "2024-03-01 02:00 PM", action: "Lead Created", note: "Small online shop looking for automation" },
      { date: "2024-03-01 04:00 PM", action: "Called", note: "Interested but needs to check with accountant", duration: "6 min" },
      { date: "2024-03-03 09:00 AM", action: "Demo/Help Scheduled", note: "Watched demo, asked many questions" },
      { date: "2024-03-05 02:00 PM", action: "Lead Marked Lost", note: "Customer decided to go with competitor, better pricing" }
    ]
  },
  {
    id: 13,
    name: "Vikram Verma",
    email: "demo13@example.test",
    phone: "+1 202 555 112",
    source: "Website",
    status: "Contacted",
    leadScore: 7,
    serviceType: "Freelancing",
    companyName: "Digital Agency Ltd",
    dateAdded: "2024-03-06 01:30 PM",
    assignedTo: "Rahul Verma",
    revenue: 16000,
    timeline: [
      { date: "2024-03-06 01:30 PM", action: "Lead Created", note: "Digital agency with 20+ freelancers on payroll" },
      { date: "2024-03-06 03:00 PM", action: "Called", note: "Wants to discuss volume licensing", duration: "9 min" }
    ]
  },
  {
    id: 14,
    name: "Priya Bhat",
    email: "demo14@example.test",
    phone: "+1 202 555 113",
    source: "LinkedIn",
    status: "Bought",
    leadScore: 9,
    serviceType: "GST Invoice Manager",
    companyName: "Distribution Co",
    dateAdded: "2024-02-28 10:00 AM",
    assignedTo: "Priya Sharma",
    revenue: 42000,
    timeline: [
      { date: "2024-02-28 10:00 AM", action: "Lead Created", note: "Distribution company with complex GST structure" },
      { date: "2024-02-28 03:00 PM", action: "Called", note: "Looking for immediate implementation", duration: "13 min" },
      { date: "2024-02-29 02:00 PM", action: "Demo/Help Scheduled", note: "Attended full implementation walkthrough" },
      { date: "2024-03-01 11:00 AM", action: "Deal Closed", note: "Signed 2-year contract, 5 users, paid upfront" }
    ]
  },
  {
    id: 15,
    name: "Deepak Nair",
    email: "demo15@example.test",
    phone: "+1 202 555 114",
    source: "Twitter",
    status: "New",
    leadScore: 6,
    serviceType: "Cheque Manager",
    companyName: "Logistics Corp",
    dateAdded: "2024-03-06 12:00 PM",
    assignedTo: "Amit Patel",
    revenue: 20000,
    timeline: [
      { date: "2024-03-06 12:00 PM", action: "Lead Created", note: "Logistics company evaluating digital payment solutions" }
    ]
  }
];

// Sales team members
export const salesTeam = [
  { id: 1, name: "Priya Sharma", dealsWon: 45, dealsInProgress: 12 },
  { id: 2, name: "Amit Patel", dealsWon: 38, dealsInProgress: 9 },
  { id: 3, name: "Rahul Verma", dealsWon: 29, dealsInProgress: 11 }
];

// Dashboard analytics data
export const analyticsData = {
  leadsBySource: [
    { name: "Facebook", value: 342, color: "#4267B2" },
    { name: "Google Ads", value: 408, color: "#DB4437" },
    { name: "Website", value: 298, color: "#0F9D58" },
    { name: "Twitter", value: 199, color: "#1DA1F2" }
  ],
  conversionFunnel: [
    { stage: "New", count: 287, percentage: 100 },
    { stage: "Contacted", count: 234, percentage: 82 },
    { stage: "Demo/Help Scheduled", count: 178, percentage: 62 },
    { stage: "Negotiating", count: 156, percentage: 54 },
    { stage: "Bought", count: 248, percentage: 86 }
  ],
  recentActivity: [
    { time: "2 min ago", action: "New lead from Facebook — Rajesh Kumar interested in Cheque Manager" },
    { time: "8 min ago", action: "Priya Sharma closed ₹20K/month deal with Meera Krishnan" },
    { time: "25 min ago", action: "Demo scheduled — Vikram Singh, Cheque Manager at 2 PM" },
    { time: "1 hour ago", action: "Amit Patel moved Suresh Iyer to Negotiating stage" }
  ]
};
