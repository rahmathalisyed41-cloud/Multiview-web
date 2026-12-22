import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  FOUNDER_EMAIL,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  type AppConfig,
  type AuditLog,
  type CuratedStream,
  DB_CONSTRAINTS,
  DEFAULT_APP_CONFIG,
  type FounderMetrics,
  getPlanById,
  type SavedWorkspace,
  type SubscriptionPayment,
  type SubscriptionPlanId,
  type SupportMessage,
  type UserProfile,
  type UserSubscription,
} from '../types/database';

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampScreens(value: number): number {
  if (!Number.isFinite(value)) return 4;
  return Math.max(DB_CONSTRAINTS.MIN_SCREENS, Math.min(DB_CONSTRAINTS.MAX_SCREENS, Math.round(value)));
}

async function writeAuditLog(
  actorUid: string,
  action: string,
  targetCollection: string,
  targetId: string,
  summary: string
): Promise<void> {
  const path = 'auditLogs';
  try {
    await addDoc(collection(db, path), {
      actorUid,
      action: clampString(action, 80) || 'ADMIN_ACTION',
      targetCollection: clampString(targetCollection, 60) || 'unknown',
      targetId: clampString(targetId, 128) || 'unknown',
      summary: clampString(summary, DB_CONSTRAINTS.AUDIT_SUMMARY_MAX) || 'Admin update',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadGlobalAppConfig(): Promise<AppConfig> {
  const path = 'appConfig/global';
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'global'));
    if (!snap.exists()) {
      return DEFAULT_APP_CONFIG;
    }
    const data = snap.data() as Partial<AppConfig>;
    return {
      brandName: data.brandName || DEFAULT_APP_CONFIG.brandName,
      announcementText: data.announcementText ?? '',
      announcementActive: Boolean(data.announcementActive),
      maintenanceMode: Boolean(data.maintenanceMode),
      defaultLayout: clampScreens(data.defaultLayout ?? DEFAULT_APP_CONFIG.defaultLayout),
      maxScreensAllowed: Math.max(2, clampScreens(data.maxScreensAllowed ?? DEFAULT_APP_CONFIG.maxScreensAllowed)),
      allowPublicPresets: data.allowPublicPresets ?? true,
      adsEnabled: Boolean(data.adsEnabled),
      adsenseClientId: data.adsenseClientId ?? '',
      adsenseSlotId: data.adsenseSlotId ?? '',
      upiId: data.upiId ?? '',
      upiPayeeName: data.upiPayeeName || data.brandName || DEFAULT_APP_CONFIG.upiPayeeName,
      subscriptionsEnabled: data.subscriptionsEnabled ?? true,
      requireSubscription: Boolean(data.requireSubscription),
      updatedAt: data.updatedAt,
      updatedByUid: data.updatedByUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveGlobalAppConfig(
  founderUid: string,
  input: Omit<AppConfig, 'updatedAt' | 'updatedByUid'>
): Promise<void> {
  const path = 'appConfig/global';
  const maxScreens = Math.max(2, clampScreens(input.maxScreensAllowed));
  const defaultLayout = Math.min(maxScreens, clampScreens(input.defaultLayout));
  const clientId = clampString(input.adsenseClientId, DB_CONSTRAINTS.ADSENSE_CLIENT_MAX);
  const slotId = clampString(input.adsenseSlotId, DB_CONSTRAINTS.ADSENSE_SLOT_MAX);
  const upiId = clampString(input.upiId, DB_CONSTRAINTS.UPI_ID_MAX);
  const upiPayeeName =
    clampString(input.upiPayeeName, DB_CONSTRAINTS.UPI_PAYEE_NAME_MAX) ||
    clampString(input.brandName, DB_CONSTRAINTS.BRAND_NAME_MAX) ||
    'MultiView';

  if (!DB_CONSTRAINTS.ADSENSE_CLIENT_REGEX.test(clientId)) {
    throw new Error('Invalid AdSense Publisher ID. Format must be ca-pub-XXXXXXXXXXXXXXXX or empty.');
  }
  if (!DB_CONSTRAINTS.ADSENSE_SLOT_REGEX.test(slotId)) {
    throw new Error('Invalid AdSense Slot ID. Use digits only or leave empty.');
  }
  if (!DB_CONSTRAINTS.UPI_ID_REGEX.test(upiId)) {
    throw new Error('Invalid UPI ID format. Example: yourname@oksbi or yournumber@ybl.');
  }

  try {
    await setDoc(doc(db, 'appConfig', 'global'), {
      brandName: clampString(input.brandName, DB_CONSTRAINTS.BRAND_NAME_MAX) || 'MultiView',
      announcementText: clampString(input.announcementText, DB_CONSTRAINTS.ANNOUNCEMENT_MAX),
      announcementActive: Boolean(input.announcementActive),
      maintenanceMode: Boolean(input.maintenanceMode),
      defaultLayout,
      maxScreensAllowed: maxScreens,
      allowPublicPresets: Boolean(input.allowPublicPresets),
      adsEnabled: Boolean(input.adsEnabled),
      adsenseClientId: clientId,
      adsenseSlotId: slotId,
      upiId,
      upiPayeeName,
      subscriptionsEnabled: Boolean(input.subscriptionsEnabled),
      requireSubscription: Boolean(input.requireSubscription),
      updatedAt: serverTimestamp(),
      updatedByUid: founderUid,
    });
    await writeAuditLog(
      founderUid,
      'UPDATE_APP_CONFIG',
      'appConfig',
      'global',
      `Updated site config (UPI: ${upiId ? 'Set' : 'Unset'}, Paywall: ${input.requireSubscription ? 'On' : 'Off'}, Max screens: ${maxScreens})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadActiveCuratedStreams(): Promise<CuratedStream[]> {
  const path = 'curatedStreams';
  try {
    const q = query(
      collection(db, path),
      where('isActive', '==', true),
      limit(12)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CuratedStream, 'id'>),
    }));
    return items.sort(
      (a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAllCuratedStreams(): Promise<CuratedStream[]> {
  const path = 'curatedStreams';
  try {
    const q = query(
      collection(db, path),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CuratedStream, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCuratedStream(
  founderUid: string,
  input: {
    title: string;
    category: string;
    videoId: string;
    canonicalUrl: string;
    recommendedScreens: number;
    isActive: boolean;
  }
): Promise<string> {
  const path = 'curatedStreams';
  const title = clampString(input.title, DB_CONSTRAINTS.STREAM_TITLE_MAX);
  const category = clampString(input.category, DB_CONSTRAINTS.STREAM_CATEGORY_MAX) || 'Featured';
  if (!title) {
    throw new Error('Stream title is required.');
  }
  if (!DB_CONSTRAINTS.VIDEO_ID_REGEX.test(input.videoId)) {
    throw new Error('Invalid 11-character YouTube video ID.');
  }

  try {
    const docRef = await addDoc(collection(db, path), {
      title,
      category,
      videoId: input.videoId,
      canonicalUrl: clampString(input.canonicalUrl, DB_CONSTRAINTS.CANONICAL_URL_MAX),
      recommendedScreens: clampScreens(input.recommendedScreens),
      isActive: Boolean(input.isActive),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdByUid: founderUid,
    });
    await writeAuditLog(
      founderUid,
      'CREATE_CURATED_STREAM',
      path,
      docRef.id,
      `Added curated stream "${title}" (${input.videoId})`
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCuratedStream(
  founderUid: string,
  streamId: string,
  input: {
    title: string;
    category: string;
    videoId: string;
    canonicalUrl: string;
    recommendedScreens: number;
    isActive: boolean;
  }
): Promise<void> {
  const path = `curatedStreams/${streamId}`;
  const title = clampString(input.title, DB_CONSTRAINTS.STREAM_TITLE_MAX);
  const category = clampString(input.category, DB_CONSTRAINTS.STREAM_CATEGORY_MAX) || 'Featured';
  if (!title) {
    throw new Error('Stream title is required.');
  }
  if (!DB_CONSTRAINTS.VIDEO_ID_REGEX.test(input.videoId)) {
    throw new Error('Invalid 11-character YouTube video ID.');
  }

  try {
    await updateDoc(doc(db, 'curatedStreams', streamId), {
      title,
      category,
      videoId: input.videoId,
      canonicalUrl: clampString(input.canonicalUrl, DB_CONSTRAINTS.CANONICAL_URL_MAX),
      recommendedScreens: clampScreens(input.recommendedScreens),
      isActive: Boolean(input.isActive),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      founderUid,
      'UPDATE_CURATED_STREAM',
      'curatedStreams',
      streamId,
      `Updated curated stream "${title}" (Active: ${input.isActive ? 'Yes' : 'No'})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCuratedStream(
  founderUid: string,
  streamId: string,
  streamTitle: string
): Promise<void> {
  const path = `curatedStreams/${streamId}`;
  try {
    await deleteDoc(doc(db, 'curatedStreams', streamId));
    await writeAuditLog(
      founderUid,
      'DELETE_CURATED_STREAM',
      'curatedStreams',
      streamId,
      `Removed curated stream "${clampString(streamTitle, 80)}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncUserAccountOnLogin(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;
  const isFounderUser =
    user.email === FOUNDER_EMAIL && user.emailVerified === true;

  const displayName =
    clampString(user.displayName || user.email?.split('@')[0] || 'User', DB_CONSTRAINTS.DISPLAY_NAME_MAX) ||
    'User';
  const photoUrl = clampString(user.photoURL || '', DB_CONSTRAINTS.PHOTO_URL_MAX);

  try {
    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        photoUrl,
        role: isFounderUser ? 'founder' : 'member',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        photoUrl,
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
    }

    if (user.email) {
      const privateRef = doc(db, 'users', user.uid, 'private', 'info');
      const privateSnap = await getDoc(privateRef);
      if (!privateSnap.exists()) {
        await setDoc(privateRef, {
          uid: user.uid,
          email: clampString(user.email, 160),
          emailVerified: Boolean(user.emailVerified),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(privateRef, {
          email: clampString(user.email, 160),
          emailVerified: Boolean(user.emailVerified),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (isFounderUser) {
      const adminRef = doc(db, 'admins', user.uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid: user.uid,
          role: 'founder',
          createdAt: serverTimestamp(),
        });
      }
    }

    const updatedSnap = await getDoc(userRef);
    const data = updatedSnap.data() as Omit<UserProfile, 'email'> | undefined;
    return {
      uid: user.uid,
      displayName: data?.displayName ?? displayName,
      photoUrl: data?.photoUrl ?? photoUrl,
      role: isFounderUser ? 'founder' : data?.role ?? 'member',
      status: data?.status ?? 'active',
      email: user.email ?? undefined,
      createdAt: data?.createdAt,
      updatedAt: data?.updatedAt,
      lastLoginAt: data?.lastLoginAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${privatePath}`);
  }
}

export async function loadUserWorkspaces(uid: string): Promise<SavedWorkspace[]> {
  const path = `users/${uid}/workspaces`;
  try {
    const q = query(
      collection(db, 'users', uid, 'workspaces'),
      orderBy('updatedAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SavedWorkspace, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserWorkspace(
  uid: string,
  input: {
    title: string;
    videoId: string;
    canonicalUrl: string;
    screenCount: number;
    syncEnabled: boolean;
  }
): Promise<string> {
  const path = `users/${uid}/workspaces`;
  const title = clampString(input.title, DB_CONSTRAINTS.WORKSPACE_TITLE_MAX);
  if (!title) {
    throw new Error('Workspace name is required.');
  }
  if (!DB_CONSTRAINTS.VIDEO_ID_REGEX.test(input.videoId)) {
    throw new Error('Invalid YouTube video ID.');
  }

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'workspaces'), {
      ownerUid: uid,
      title,
      videoId: input.videoId,
      canonicalUrl: clampString(input.canonicalUrl, DB_CONSTRAINTS.CANONICAL_URL_MAX),
      screenCount: clampScreens(input.screenCount),
      syncEnabled: Boolean(input.syncEnabled),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserWorkspace(uid: string, workspaceId: string): Promise<void> {
  const path = `users/${uid}/workspaces/${workspaceId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workspaces', workspaceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadUserSupportMessages(uid: string): Promise<SupportMessage[]> {
  const path = 'supportMessages';
  try {
    const q = query(
      collection(db, path),
      where('senderUid', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SupportMessage, 'id'>),
    }));
    return list.sort(
      (a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitSupportMessage(
  user: User,
  input: { subject: string; message: string; videoUrl: string }
): Promise<string> {
  const path = 'supportMessages';
  const subject = clampString(input.subject, DB_CONSTRAINTS.SUPPORT_SUBJECT_MAX);
  const message = clampString(input.message, DB_CONSTRAINTS.SUPPORT_MESSAGE_MAX);
  const videoUrl = clampString(input.videoUrl, DB_CONSTRAINTS.SUPPORT_VIDEO_URL_MAX);
  const senderName =
    clampString(user.displayName || user.email?.split('@')[0] || 'User', DB_CONSTRAINTS.DISPLAY_NAME_MAX) ||
    'User';

  if (!subject || !message) {
    throw new Error('Subject and message are required.');
  }

  try {
    const docRef = await addDoc(collection(db, path), {
      senderUid: user.uid,
      senderName,
      subject,
      message,
      videoUrl,
      status: 'open',
      adminNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadUserSubscription(uid: string): Promise<UserSubscription | null> {
  const path = `users/${uid}/subscription/active`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'subscription', 'active'));
    if (!snap.exists()) return null;
    return snap.data() as UserSubscription;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadUserSubscriptionPayments(uid: string): Promise<SubscriptionPayment[]> {
  const path = 'subscriptionPayments';
  try {
    const q = query(
      collection(db, path),
      where('userUid', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SubscriptionPayment, 'id'>),
    }));
    return list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitSubscriptionPayment(
  user: User,
  input: {
    planId: SubscriptionPlanId;
    orderRef: string;
    utrNumber: string;
    payerUpiId: string;
    upiIdUsed: string;
  }
): Promise<string> {
  const plan = getPlanById(input.planId);
  const utrNumber = input.utrNumber.trim().replace(/\s+/g, '').toUpperCase();
  const payerUpiId = input.payerUpiId.trim();
  const upiIdUsed = input.upiIdUsed.trim();
  const orderRef = input.orderRef.trim().toUpperCase();
  const userName =
    clampString(user.displayName || user.email?.split('@')[0] || 'User', DB_CONSTRAINTS.DISPLAY_NAME_MAX) ||
    'User';

  if (!DB_CONSTRAINTS.UTR_REGEX.test(utrNumber)) {
    throw new Error('Enter a valid 12–22 character UTR / UPI Transaction Reference Number.');
  }
  if (!DB_CONSTRAINTS.UPI_ID_REGEX.test(payerUpiId)) {
    throw new Error('Optional sender UPI ID format is invalid (example: name@oksbi).');
  }
  if (!DB_CONSTRAINTS.REQUIRED_UPI_ID_REGEX.test(upiIdUsed)) {
    throw new Error('Payments are not configured yet. Please ask the admin to add a UPI ID.');
  }
  if (!DB_CONSTRAINTS.ORDER_REF_REGEX.test(orderRef)) {
    throw new Error('Invalid order reference ID. Please reopen checkout and try again.');
  }

  const paymentId = `UTR-${utrNumber}`;
  const path = `subscriptionPayments/${paymentId}`;

  try {
    await setDoc(doc(db, 'subscriptionPayments', paymentId), {
      userUid: user.uid,
      userName,
      planId: plan.id,
      planLabel: plan.label,
      durationDays: plan.durationDays,
      amountInr: plan.amountInr,
      orderRef,
      utrNumber,
      payerUpiId,
      upiIdUsed,
      status: 'pending',
      adminNotes: '',
      reviewedByUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return paymentId;
  } catch (error: unknown) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied' || code === 'already-exists') {
      throw new Error(
        'This UTR number has already been submitted or could not be saved. Please double-check your 12-digit UTR number from Google Pay / PhonePe.'
      );
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// -----------------------------------------------------------------------------
// Founder Admin Operations (Protected server-side by isFounder() rules)
// -----------------------------------------------------------------------------

export async function loadFounderMetrics(): Promise<FounderMetrics> {
  try {
    const [usersCount, streamsCount, openTicketsCount, pendingPaymentsCount, logsCount] =
      await Promise.all([
        getCountFromServer(collection(db, 'users')),
        getCountFromServer(collection(db, 'curatedStreams')),
        getCountFromServer(query(collection(db, 'supportMessages'), where('status', '==', 'open'))),
        getCountFromServer(
          query(collection(db, 'subscriptionPayments'), where('status', '==', 'pending'))
        ),
        getCountFromServer(collection(db, 'auditLogs')),
      ]);
    return {
      totalUsers: usersCount.data().count,
      totalCuratedStreams: streamsCount.data().count,
      openSupportTickets: openTicketsCount.data().count,
      pendingPayments: pendingPaymentsCount.data().count,
      totalAuditLogs: logsCount.data().count,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'founderMetrics');
  }
}

export async function loadAllSubscriptionPayments(): Promise<SubscriptionPayment[]> {
  const path = 'subscriptionPayments';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SubscriptionPayment, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reviewSubscriptionPayment(
  founderUid: string,
  payment: SubscriptionPayment,
  decision: 'approved' | 'rejected',
  adminNotes: string
): Promise<Date | null> {
  const paymentPath = `subscriptionPayments/${payment.id}`;
  const subPath = `users/${payment.userUid}/subscription/active`;
  const cleanNotes = clampString(adminNotes, DB_CONSTRAINTS.ADMIN_NOTES_MAX);

  try {
    const batch = writeBatch(db);
    let expiresDate: Date | null = null;

    batch.update(doc(db, 'subscriptionPayments', payment.id), {
      status: decision,
      adminNotes: cleanNotes,
      reviewedByUid: founderUid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (decision === 'approved') {
      const subRef = doc(db, 'users', payment.userUid, 'subscription', 'active');
      const existingSnap = await getDoc(subRef);
      const nowMs = Date.now();
      let baseMs = nowMs;
      let startsAtTs = Timestamp.fromMillis(nowMs);

      if (existingSnap.exists()) {
        const existingSub = existingSnap.data() as UserSubscription;
        const currentExpMs = existingSub.expiresAt?.toMillis() ?? 0;
        if (existingSub.status === 'active' && currentExpMs > nowMs) {
          baseMs = currentExpMs;
          if (existingSub.startsAt) {
            startsAtTs = existingSub.startsAt;
          }
        }
      }

      expiresDate = new Date(baseMs + payment.durationDays * 24 * 60 * 60 * 1000);
      batch.set(subRef, {
        userUid: payment.userUid,
        planId: payment.planId,
        planLabel: payment.planLabel,
        amountInr: payment.amountInr,
        status: 'active',
        startsAt: startsAtTs,
        expiresAt: Timestamp.fromDate(expiresDate),
        lastPaymentId: payment.id,
        updatedByUid: founderUid,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await writeAuditLog(
      founderUid,
      decision === 'approved' ? 'APPROVE_UPI_PAYMENT' : 'REJECT_UPI_PAYMENT',
      'subscriptionPayments',
      payment.id,
      `${decision === 'approved' ? 'Approved' : 'Rejected'} ₹${payment.amountInr} (${payment.planLabel}) UTR ${payment.utrNumber} for ${payment.userName}`
    );
    return expiresDate;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${paymentPath} / ${subPath}`);
  }
}

export async function deleteSubscriptionPayment(
  founderUid: string,
  paymentId: string,
  utrNumber: string
): Promise<void> {
  const path = `subscriptionPayments/${paymentId}`;
  try {
    await deleteDoc(doc(db, 'subscriptionPayments', paymentId));
    await writeAuditLog(
      founderUid,
      'DELETE_UPI_PAYMENT',
      'subscriptionPayments',
      paymentId,
      `Deleted payment submission UTR ${utrNumber}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function grantManualSubscription(
  founderUid: string,
  targetUid: string,
  targetName: string,
  planId: SubscriptionPlanId
): Promise<Date> {
  const plan = getPlanById(planId);
  const path = `users/${targetUid}/subscription/active`;
  try {
    const subRef = doc(db, 'users', targetUid, 'subscription', 'active');
    const existingSnap = await getDoc(subRef);
    const nowMs = Date.now();
    let baseMs = nowMs;
    let startsAtTs = Timestamp.fromMillis(nowMs);

    if (existingSnap.exists()) {
      const existingSub = existingSnap.data() as UserSubscription;
      const currentExpMs = existingSub.expiresAt?.toMillis() ?? 0;
      if (existingSub.status === 'active' && currentExpMs > nowMs) {
        baseMs = currentExpMs;
        if (existingSub.startsAt) startsAtTs = existingSub.startsAt;
      }
    }

    const expiresDate = new Date(baseMs + plan.durationDays * 24 * 60 * 60 * 1000);
    await setDoc(subRef, {
      userUid: targetUid,
      planId: plan.id,
      planLabel: plan.label,
      amountInr: plan.amountInr,
      status: 'active',
      startsAt: startsAtTs,
      expiresAt: Timestamp.fromDate(expiresDate),
      lastPaymentId: 'MANUAL_FOUNDER_GRANT',
      updatedByUid: founderUid,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      founderUid,
      'MANUAL_GRANT_PLAN',
      'users',
      targetUid,
      `Manually granted ${plan.label} (₹${plan.amountInr}) to ${clampString(targetName, 60)}`
    );
    return expiresDate;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeUserSubscription(
  founderUid: string,
  targetUid: string,
  targetName: string
): Promise<void> {
  const path = `users/${targetUid}/subscription/active`;
  try {
    const subRef = doc(db, 'users', targetUid, 'subscription', 'active');
    const existingSnap = await getDoc(subRef);
    if (!existingSnap.exists()) return;
    const existingSub = existingSnap.data() as UserSubscription;
    await setDoc(subRef, {
      userUid: targetUid,
      planId: existingSub.planId,
      planLabel: existingSub.planLabel,
      amountInr: existingSub.amountInr,
      status: 'revoked',
      startsAt: existingSub.startsAt ?? serverTimestamp(),
      expiresAt: existingSub.expiresAt ?? serverTimestamp(),
      lastPaymentId: existingSub.lastPaymentId,
      updatedByUid: founderUid,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      founderUid,
      'REVOKE_PLAN',
      'users',
      targetUid,
      `Revoked active subscription for ${clampString(targetName, 60)}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUsersDirectory(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), orderBy('lastLoginAt', 'desc'), limit(25));
    const snap = await getDocs(q);
    const profiles = snap.docs.map((d) => ({
      ...(d.data() as UserProfile),
      uid: d.id,
    }));

    // Fetch isolated PII emails for visible users (Founder-only permission)
    const emailResults = await Promise.allSettled(
      profiles.map((p) => getDoc(doc(db, 'users', p.uid, 'private', 'info')))
    );

    return profiles.map((p, idx) => {
      const res = emailResults[idx];
      if (res.status === 'fulfilled' && res.value.exists()) {
        const info = res.value.data() as { email?: string };
        return { ...p, email: info.email };
      }
      return p;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserModerationStatus(
  founderUid: string,
  targetUid: string,
  nextStatus: 'active' | 'suspended'
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      founderUid,
      'MODERATE_USER',
      'users',
      targetUid,
      `Set user ${targetUid} status to ${nextStatus}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadAllSupportMessages(): Promise<SupportMessage[]> {
  const path = 'supportMessages';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SupportMessage, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateSupportTicket(
  founderUid: string,
  messageId: string,
  status: 'open' | 'resolved',
  adminNotes: string
): Promise<void> {
  const path = `supportMessages/${messageId}`;
  try {
    await updateDoc(doc(db, 'supportMessages', messageId), {
      status,
      adminNotes: clampString(adminNotes, DB_CONSTRAINTS.ADMIN_NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      founderUid,
      'UPDATE_SUPPORT_TICKET',
      'supportMessages',
      messageId,
      `Marked support ticket ${messageId} as ${status}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSupportTicket(
  founderUid: string,
  messageId: string
): Promise<void> {
  const path = `supportMessages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'supportMessages', messageId));
    await writeAuditLog(
      founderUid,
      'DELETE_SUPPORT_TICKET',
      'supportMessages',
      messageId,
      `Deleted support ticket ${messageId}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadAuditLogs(): Promise<AuditLog[]> {
  const path = 'auditLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AuditLog, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
