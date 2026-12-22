import type { Timestamp } from 'firebase/firestore';

// Synchronized validation constants matching firebase-blueprint.json & firestore.rules
export const DB_CONSTRAINTS = {
  BRAND_NAME_MAX: 60,
  ANNOUNCEMENT_MAX: 240,
  ADSENSE_CLIENT_MAX: 40,
  ADSENSE_CLIENT_REGEX: /^(|ca-pub-[0-9]{10,20})$/,
  ADSENSE_SLOT_MAX: 30,
  ADSENSE_SLOT_REGEX: /^[0-9]{0,20}$/,
  STREAM_TITLE_MAX: 120,
  STREAM_CATEGORY_MAX: 40,
  VIDEO_ID_REGEX: /^[a-zA-Z0-9_-]{11}$/,
  CANONICAL_URL_MAX: 200,
  DISPLAY_NAME_MAX: 80,
  PHOTO_URL_MAX: 500,
  WORKSPACE_TITLE_MAX: 100,
  SUPPORT_SUBJECT_MAX: 120,
  SUPPORT_MESSAGE_MAX: 2000,
  SUPPORT_VIDEO_URL_MAX: 300,
  ADMIN_NOTES_MAX: 500,
  AUDIT_SUMMARY_MAX: 240,
  UPI_ID_MAX: 100,
  UPI_ID_REGEX: /^(|[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32})$/,
  REQUIRED_UPI_ID_REGEX: /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/,
  UPI_PAYEE_NAME_MAX: 80,
  ORDER_REF_REGEX: /^MV-[A-Z0-9-]{3,36}$/,
  UTR_REGEX: /^[A-Z0-9]{12,22}$/,
  MIN_SCREENS: 1,
  MAX_SCREENS: 110,
} as const;

export type SubscriptionPlanId = '1m' | '2m' | '3m' | '6m' | '12m';

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  label: string;
  hindiLabel: string;
  durationMonths: number;
  durationDays: number;
  amountInr: number;
  perMonthInr: number;
  savingsPercent: number;
  badge?: string;
  highlighted?: boolean;
  features: string[];
}

export const SUBSCRIPTION_PLANS: readonly SubscriptionPlan[] = [
  {
    id: '1m',
    label: '1 Month',
    hindiLabel: '1 महीना',
    durationMonths: 1,
    durationDays: 30,
    amountInr: 199,
    perMonthInr: 199,
    savingsPercent: 0,
    features: [
      'Unlimited videos (अनलिमिटेड वीडियोज़)',
      'Up to 110 synchronized screens',
      'Direct Google Pay / PhonePe UPI',
      'Cloud saved workspaces',
    ],
  },
  {
    id: '2m',
    label: '2 Months',
    hindiLabel: '2 महीने',
    durationMonths: 2,
    durationDays: 60,
    amountInr: 299,
    perMonthInr: 150,
    savingsPercent: 25,
    badge: 'Save 25%',
    features: [
      'Unlimited videos (अनलिमिटेड वीडियोज़)',
      'Up to 110 synchronized screens',
      'Direct Google Pay / PhonePe UPI',
      'Cloud saved workspaces',
    ],
  },
  {
    id: '3m',
    label: '3 Months',
    hindiLabel: '3 महीने',
    durationMonths: 3,
    durationDays: 90,
    amountInr: 399,
    perMonthInr: 133,
    savingsPercent: 33,
    badge: 'Popular',
    features: [
      'Unlimited videos (अनलिमिटेड वीडियोज़)',
      'Up to 110 synchronized screens',
      'Direct Google Pay / PhonePe UPI',
      'Priority support inbox',
    ],
  },
  {
    id: '6m',
    label: '6 Months',
    hindiLabel: '6 महीने',
    durationMonths: 6,
    durationDays: 180,
    amountInr: 499,
    perMonthInr: 83,
    savingsPercent: 58,
    badge: 'Best Value',
    highlighted: true,
    features: [
      'Unlimited videos (अनलिमिटेड वीडियोज़)',
      'Up to 110 synchronized screens',
      'Direct Google Pay / PhonePe UPI',
      'Priority support inbox',
    ],
  },
  {
    id: '12m',
    label: '12 Months',
    hindiLabel: '12 महीने',
    durationMonths: 12,
    durationDays: 365,
    amountInr: 899,
    perMonthInr: 75,
    savingsPercent: 62,
    badge: 'Save 62%',
    features: [
      'Unlimited videos (अनलिमिटेड वीडियोज़)',
      'Up to 110 synchronized screens',
      'Direct Google Pay / PhonePe UPI',
      '1 full year · Priority support',
    ],
  },
] as const;

export function getPlanById(planId: SubscriptionPlanId): SubscriptionPlan {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId) ?? SUBSCRIPTION_PLANS[0];
}

export interface AppConfig {
  brandName: string;
  announcementText: string;
  announcementActive: boolean;
  maintenanceMode: boolean;
  defaultLayout: number;
  maxScreensAllowed: number;
  allowPublicPresets: boolean;
  adsEnabled: boolean;
  adsenseClientId: string;
  adsenseSlotId: string;
  upiId: string;
  upiPayeeName: string;
  subscriptionsEnabled: boolean;
  requireSubscription: boolean;
  updatedAt?: Timestamp;
  updatedByUid?: string;
}

export const DEFAULT_APP_CONFIG: AppConfig = {
  brandName: 'MultiView',
  announcementText: '',
  announcementActive: false,
  maintenanceMode: false,
  defaultLayout: 4,
  maxScreensAllowed: 110,
  allowPublicPresets: true,
  adsEnabled: false,
  adsenseClientId: '',
  adsenseSlotId: '',
  upiId: '',
  upiPayeeName: 'MultiView',
  subscriptionsEnabled: true,
  requireSubscription: false,
};

export interface CuratedStream {
  id: string;
  title: string;
  category: string;
  videoId: string;
  canonicalUrl: string;
  recommendedScreens: number;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  createdByUid: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoUrl: string;
  role: 'member' | 'founder';
  status: 'active' | 'suspended';
  email?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  lastLoginAt?: Timestamp;
}

export interface SavedWorkspace {
  id: string;
  ownerUid: string;
  title: string;
  videoId: string;
  canonicalUrl: string;
  screenCount: number;
  syncEnabled: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SupportMessage {
  id: string;
  senderUid: string;
  senderName: string;
  subject: string;
  message: string;
  videoUrl: string;
  status: 'open' | 'resolved';
  adminNotes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SubscriptionPayment {
  id: string;
  userUid: string;
  userName: string;
  planId: SubscriptionPlanId;
  planLabel: string;
  durationDays: number;
  amountInr: number;
  orderRef: string;
  utrNumber: string;
  payerUpiId: string;
  upiIdUsed: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNotes: string;
  reviewedByUid: string;
  reviewedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserSubscription {
  userUid: string;
  planId: SubscriptionPlanId;
  planLabel: string;
  amountInr: number;
  status: 'active' | 'expired' | 'revoked';
  startsAt?: Timestamp;
  expiresAt?: Timestamp;
  lastPaymentId: string;
  updatedByUid: string;
  updatedAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp;
}

export interface FounderMetrics {
  totalUsers: number;
  totalCuratedStreams: number;
  openSupportTickets: number;
  pendingPayments: number;
  totalAuditLogs: number;
}
