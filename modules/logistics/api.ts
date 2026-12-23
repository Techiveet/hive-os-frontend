import http from "@/modules/shared/api/http";

const BASE = "logistics";
type Payload = Record<string, unknown>;
export const logisticsApi = {
  overview: () => http.get(`${BASE}/overview`),
  references: () => http.get(`${BASE}/reference-data`),
  // Customers are managed under the Logistics licence alone; they are the same records Sales uses.
  customers: (params?: Record<string, unknown>) => http.get(`${BASE}/customers`, { params }),
  portalAccess: (params?: Record<string, unknown>) => http.get(`${BASE}/portal-access`, { params }),
  createPortalAccess: (payload: Payload) => http.post(`${BASE}/portal-access`, payload),
  updatePortalAccess: (id: number | string, payload: Payload) => http.patch(`${BASE}/portal-access/${id}`, payload),
  createCustomer: (payload: Payload) => http.post(`${BASE}/customers`, payload),
  updateCustomer: (id: number | string, payload: Payload) => http.put(`${BASE}/customers/${id}`, payload),
  selector: (type: string, search = "", page = 1, ids?: number[], extra?: Record<string, unknown>) =>
    http.get(`${BASE}/reference-data/select`, {
      params: { type, search: search || undefined, page, per_page: 20, ids, ...extra },
    }),
  rateSheets: (params?: Record<string, unknown>) =>
    http.get(`${BASE}/rate-sheets`, { params }),
  rateSheet: (id: number | string) => http.get(`${BASE}/rate-sheets/${id}`),
  transportNodes: (params?: Record<string, unknown>) => http.get(`${BASE}/transport-nodes`, { params }),
  createTransportNode: (payload: Payload) => http.post(`${BASE}/transport-nodes`, payload),
  updateTransportNode: (id: number | string, payload: Payload) => http.put(`${BASE}/transport-nodes/${id}`, payload),
  marginRules: (params?: Record<string, unknown>) => http.get(`${BASE}/margin-rules`, { params }),
  createMarginRule: (payload: Payload) => http.post(`${BASE}/margin-rules`, payload),
  updateMarginRule: (id: number | string, payload: Payload) => http.put(`${BASE}/margin-rules/${id}`, payload),
  createRateSheet: (payload: Payload) =>
    http.post(`${BASE}/rate-sheets`, payload),
  reviseRateSheet: (id: number | string, version: Payload) =>
    http.post(`${BASE}/rate-sheets/${id}/revisions`, { version }),
  activateRateSheet: (id: number | string) =>
    http.post(`${BASE}/rate-sheets/${id}/activate`),
  lookupRates: (params: Record<string, unknown>) =>
    http.get(`${BASE}/rates/lookup`, { params }),
  quotations: (params?: Record<string, unknown>) =>
    http.get(`${BASE}/quotations`, { params }),
  quotation: (id: number | string) => http.get(`${BASE}/quotations/${id}`),
  createQuotation: (payload: Payload) =>
    http.post(`${BASE}/quotations`, payload),
  reviseQuotation: (id: number | string, revision?: Payload) =>
    http.post(
      `${BASE}/quotations/${id}/revisions`,
      revision ? { revision } : {},
    ),
  duplicateQuotation: (id: number | string) =>
    http.post(`${BASE}/quotations/${id}/duplicate`),
  submitQuotation: (id: number | string, revisionId: number | string) =>
    http.post(`${BASE}/quotations/${id}/revisions/${revisionId}/submit`),
  sendQuotation: (id: number | string, revisionId: number | string) =>
    http.post(`${BASE}/quotations/${id}/revisions/${revisionId}/send`),
  acceptQuotation: (
    id: number | string,
    revisionId: number | string,
    payload: Payload,
  ) =>
    http.post(
      `${BASE}/quotations/${id}/revisions/${revisionId}/accept`,
      payload,
    ),
  rejectQuotation: (
    id: number | string,
    revisionId: number | string,
    payload: Payload,
  ) =>
    http.post(
      `${BASE}/quotations/${id}/revisions/${revisionId}/reject`,
      payload,
    ),
  // splitByProvider: true / false states the choice; leaving it out lets the server decide (one booking per carrier when several are involved).
  convertQuotation: (id: number | string, revisionId: number | string, splitByProvider?: boolean) =>
    http.post(`${BASE}/quotations/${id}/revisions/${revisionId}/convert`, splitByProvider === undefined ? undefined : { split_by_provider: splitByProvider }),
  quotationConversionPreview: (id: number | string, revisionId: number | string) => http.get(`${BASE}/quotations/${id}/revisions/${revisionId}/conversion-preview`),
  approveQuotation: (id: number | string, revisionId: number | string) => http.post(`${BASE}/quotations/${id}/revisions/${revisionId}/approve`),
  sendBackQuotation: (id: number | string, revisionId: number | string, reason: string) => http.post(`${BASE}/quotations/${id}/revisions/${revisionId}/send-back`, { reason }),
  bookingMessages: (bookingId: number | string) => http.get(`${BASE}/bookings/${bookingId}/messages`),
  sendBookingRequest: (bookingId: number | string, payload: Payload) => http.post(`${BASE}/bookings/${bookingId}/request`, payload),
  logBookingMessage: (bookingId: number | string, payload: Payload) => http.post(`${BASE}/bookings/${bookingId}/messages`, payload),
  bookings: (params?: Record<string, unknown>) =>
    http.get(`${BASE}/bookings`, { params }),
  createBooking: (payload: Payload) => http.post(`${BASE}/bookings`, payload),
  booking: (id: number | string) => http.get(`${BASE}/bookings/${id}`),
  transitionBooking: (id: number | string, payload: Payload) =>
    http.post(`${BASE}/bookings/${id}/status`, payload),
  amendBooking: (id: number | string, payload: Payload) =>
    http.post(`${BASE}/bookings/${id}/amendments`, payload),
  jobs: (params?: Record<string, unknown>) =>
    http.get(`${BASE}/jobs`, { params }),
  job: (id: number | string) => http.get(`${BASE}/jobs/${id}`),
  createJob: (payload: Payload) => http.post(`${BASE}/jobs`, payload),
  updateJob: (id: number, payload: Payload) =>
    http.put(`${BASE}/jobs/${id}`, payload),
  deleteJob: (id: number) => http.delete(`${BASE}/jobs/${id}`),
  addParty: (id: number, payload: Payload) =>
    http.post(`${BASE}/jobs/${id}/parties`, payload),
  addCargo: (id: number, payload: Payload) =>
    http.post(`${BASE}/jobs/${id}/cargo`, payload),
  addPackage: (id: number, payload: Payload) =>
    http.post(`${BASE}/jobs/${id}/packages`, payload),
  addLeg: (id: number, payload: Payload) =>
    http.post(`${BASE}/jobs/${id}/legs`, payload),
  reviseLeg: (jobId: number, legId: number, payload: Payload) =>
    http.put(`${BASE}/jobs/${jobId}/legs/${legId}`, payload),
  removeLeg: (jobId: number, legId: number) =>
    http.delete(`${BASE}/jobs/${jobId}/legs/${legId}`),
  reorderLegs: (id: number, legIds: number[]) =>
    http.post(`${BASE}/jobs/${id}/legs/reorder`, { leg_ids: legIds }),
  updateLegOperation: (jobId: number, legId: number, payload: Payload) =>
    http.patch(`${BASE}/jobs/${jobId}/legs/${legId}/operations`, payload),
  recordLegOperation: (jobId: number, legId: number, payload: Payload) =>
    http.post(`${BASE}/jobs/${jobId}/legs/${legId}/operations/events`, payload),
  createSupplyChainHandoff: (jobId: number, legId: number, payload: Payload) =>
    http.post(
      `${BASE}/jobs/${jobId}/legs/${legId}/supply-chain-handoff`,
      payload,
    ),
  equipment: (params?: Record<string, unknown>) =>
    http.get(`${BASE}/equipment`, { params }),
  equipmentItem: (id: number | string) => http.get(`${BASE}/equipment/${id}`),
  createEquipment: (payload: Payload) =>
    http.post(`${BASE}/equipment`, payload),
  assignEquipment: (id: number | string, payload: Payload) =>
    http.post(`${BASE}/equipment/${id}/assignments`, payload),
  recordEquipmentEvent: (assignmentId: number | string, payload: Payload | FormData) =>
    http.post(`${BASE}/equipment-assignments/${assignmentId}/events`, payload),
  updateEquipment: (id: number | string, payload: Payload) =>
    http.patch(`${BASE}/equipment/${id}`, payload),
  updateEquipmentReefer: (assignmentId: number | string, payload: Payload) =>
    http.put(`${BASE}/equipment-assignments/${assignmentId}/reefer`, payload),
  recordEquipmentTemperature: (assignmentId: number | string, payload: Payload) =>
    http.post(`${BASE}/equipment-assignments/${assignmentId}/temperature-readings`, payload),
  equipmentDamagePhoto: (assignmentId: number | string) =>
    http.get(`${BASE}/equipment-assignments/${assignmentId}/damage-photo`, { responseType: "blob" }),
  recordEquipmentSeal: (assignmentId: number | string, payload: Payload) =>
    http.post(`${BASE}/equipment-assignments/${assignmentId}/seals`, payload),
  recordEquipmentVgm: (assignmentId: number | string, payload: Payload) =>
    http.post(`${BASE}/equipment-assignments/${assignmentId}/vgms`, payload),
  equipmentFreeTimeRules: () => http.get(`${BASE}/equipment/free-time-rules`),
  createEquipmentFreeTimeRule: (payload: Payload) =>
    http.post(`${BASE}/equipment/free-time-rules`, payload),
  updateEquipmentFreeTimeRule: (id: number | string, payload: Payload) =>
    http.put(`${BASE}/equipment/free-time-rules/${id}`, payload),
  applyEquipmentFreeTime: (assignmentId: number | string, payload: Payload) =>
    http.post(
      `${BASE}/equipment-assignments/${assignmentId}/free-time`,
      payload,
    ),
  consolidations: (params?: Record<string, unknown>) =>
    http.get(`${BASE}/consolidations`, { params }),
  consolidation: (id: number | string) =>
    http.get(`${BASE}/consolidations/${id}`),
  createConsolidation: (payload: Payload) =>
    http.post(`${BASE}/consolidations`, payload),
  addConsolidationMember: (id: number | string, payload: Payload) =>
    http.post(`${BASE}/consolidations/${id}/members`, payload),
  removeConsolidationMember: (id: number | string, memberId: number | string) =>
    http.delete(`${BASE}/consolidations/${id}/members/${memberId}`),
  transitionConsolidation: (id: number | string, status: string) =>
    http.post(`${BASE}/consolidations/${id}/status`, { status }),
  updateConsolidation: (id: number | string, payload: Payload) =>
    http.patch(`${BASE}/consolidations/${id}`, payload),
  updateConsolidationMember: (id: number | string, memberId: number | string, payload: Payload) =>
    http.patch(`${BASE}/consolidations/${id}/members/${memberId}`, payload),
  recordConsolidationReceiving: (id: number | string, memberId: number | string, payload: Payload) =>
    http.post(`${BASE}/consolidations/${id}/members/${memberId}/receiving`, payload),
  updateConsolidationReceivingException: (id: number | string, memberId: number | string, exceptionId: number | string, payload: Payload) =>
    http.patch(`${BASE}/consolidations/${id}/members/${memberId}/receiving-exceptions/${exceptionId}`, payload),
  refreshConsolidationMembers: (id: number | string) =>
    http.post(`${BASE}/consolidations/${id}/refresh-members`),
  consolidationCostAllocations: (id: number | string) =>
    http.get(`${BASE}/consolidations/${id}/cost-allocations`),
  allocateConsolidationCost: (id: number | string, payload: Payload) =>
    http.post(`${BASE}/consolidations/${id}/cost-allocations`, payload),
  customsCases: (params?: Record<string, unknown>) => http.get(`${BASE}/customs-cases`, { params }),
  customsTaskAssignees: (params?: Record<string, unknown>) => http.get(`${BASE}/customs-task-assignees`, { params }),
  customsCase: (id: number | string) => http.get(`${BASE}/customs-cases/${id}`),
  createCustomsCase: (payload: Payload) => http.post(`${BASE}/customs-cases`, payload),
  transitionCustomsCase: (id: number | string, payload: Payload) => http.post(`${BASE}/customs-cases/${id}/status`, payload),
  updateCustomsCase: (id: number | string, payload: Payload) => http.patch(`${BASE}/customs-cases/${id}`, payload),
  recordCustomsTransitClosure: (id: number | string, payload: Payload) => http.post(`${BASE}/customs-cases/${id}/transit-closure`, payload),
  partnerAgreements: (params?: Record<string, unknown>) => http.get(`${BASE}/partner-agreements`, { params }),
  createPartnerAgreement: (payload: Payload) => http.post(`${BASE}/partner-agreements`, payload),
  updatePartnerAgreement: (id: number | string, payload: Payload) => http.patch(`${BASE}/partner-agreements/${id}`, payload),
  companyLicences: (params?: Record<string, unknown>) => http.get(`${BASE}/company-licences`, { params }),
  createCompanyLicence: (payload: Payload) => http.post(`${BASE}/company-licences`, payload),
  updateCompanyLicence: (id: number | string, payload: Payload) => http.patch(`${BASE}/company-licences/${id}`, payload),
  gateEvents: (params?: Record<string, unknown>) => http.get(`${BASE}/dry-port/gate-events`, { params }),
  createGateEvent: (payload: Payload) => http.post(`${BASE}/dry-port/gate-events`, payload),
  updateGateEvent: (id: number | string, payload: Payload) => http.patch(`${BASE}/dry-port/gate-events/${id}`, payload),
  containersInside: (params?: Record<string, unknown>) => http.get(`${BASE}/dry-port/containers-inside`, { params }),
  abandonedCargo: (params?: Record<string, unknown>) => http.get(`${BASE}/dry-port/abandoned-cargo`, { params }),
  createAbandonedCargo: (payload: Payload) => http.post(`${BASE}/dry-port/abandoned-cargo`, payload),
  updateAbandonedCargo: (id: number | string, payload: Payload) => http.patch(`${BASE}/dry-port/abandoned-cargo/${id}`, payload),
  transitionAbandonedCargo: (id: number | string, payload: Payload) => http.post(`${BASE}/dry-port/abandoned-cargo/${id}/transition`, payload),
  phaseTracker: () => http.get(`${BASE}/phase-tracker`),
  updatePhaseTracker: (payload: Payload) => http.put(`${BASE}/phase-tracker`, payload),
  jobValueChain: (id: number | string) => http.get(`${BASE}/jobs/${id}/value-chain`),
  revenueStreams: (params?: Record<string, unknown>) => http.get(`${BASE}/reports/revenue-streams`, { params }),
  addCustomsAssessment: (id: number | string, payload: Payload) => http.post(`${BASE}/customs-cases/${id}/assessments`, payload),
  removeCustomsAssessment: (id: number | string, assessmentId: number | string) => http.delete(`${BASE}/customs-cases/${id}/assessments/${assessmentId}`),
  recordCustomsInspection: (id: number | string, payload: Payload | FormData) => http.post(`${BASE}/customs-cases/${id}/inspections`, payload),
  customsInspectionPhoto: (id: number | string, inspectionId: number | string) =>
    http.get(`${BASE}/customs-cases/${id}/inspections/${inspectionId}/photo`, { responseType: "blob" }),
  addCustomsTask: (id: number | string, payload: Payload) => http.post(`${BASE}/customs-cases/${id}/tasks`, payload),
  updateCustomsTask: (id: number | string, taskId: number | string, payload: Payload) => http.patch(`${BASE}/customs-cases/${id}/tasks/${taskId}`, payload),
  syncCustomsChecklist: (id: number | string) => http.post(`${BASE}/customs-cases/${id}/sync-checklist`),
  customsEstimate: (id: number | string) => http.get(`${BASE}/customs-cases/${id}/estimate`),
  placeCustomsHold: (id: number | string, payload: Payload) => http.post(`${BASE}/customs-cases/${id}/holds`, payload),
  resolveCustomsHold: (caseId: number | string, holdId: number | string, resolution: string) => http.post(`${BASE}/customs-cases/${caseId}/holds/${holdId}/resolve`, { resolution }),
  updateCustomsChecklist: (caseId: number | string, itemId: number | string, payload: Payload) => http.patch(`${BASE}/customs-cases/${caseId}/checklist/${itemId}`, payload),
  documentTypes: (params?: Record<string, unknown>) => http.get(`${BASE}/document-types`, { params }),
  createDocumentType: (payload: Payload) => http.post(`${BASE}/document-types`, payload),
  updateDocumentType: (id: number | string, payload: Payload) => http.patch(`${BASE}/document-types/${id}`, payload),
  updateDocument: (id: number | string, payload: Payload) => http.patch(`${BASE}/documents/${id}`, payload),
  releaseDocument: (id: number | string, payload: Payload) => http.post(`${BASE}/documents/${id}/release`, payload),
  shareDocument: (id: number | string, payload: Payload) => http.post(`${BASE}/documents/${id}/share`, payload),
  documentRequirements: (jobId: number | string) => http.get(`${BASE}/documents/requirements`, { params: { forwarding_job_id: jobId } }),
  documentCrossCheck: (jobId: number | string) => http.get(`${BASE}/documents/cross-check`, { params: { forwarding_job_id: jobId } }),
  documents: (params?: Record<string, unknown>) => http.get(`${BASE}/documents`, { params }),
  document: (id: number | string) => http.get(`${BASE}/documents/${id}`),
  createDocument: (payload: Payload) => http.post(`${BASE}/documents`, payload),
  uploadDocumentVersion: (id: number | string, payload: FormData) => http.post(`${BASE}/documents/${id}/versions`, payload),
  generateDocumentVersion: (id: number | string, changeReason: string) => http.post(`${BASE}/documents/${id}/generate`, { change_reason: changeReason }),
  downloadDocumentVersion: (id: number | string, versionId: number | string) =>
    http.get(`${BASE}/documents/${id}/versions/${versionId}/download`, { responseType: "blob" }),
  transitionDocument: (id: number | string, status: string) => http.post(`${BASE}/documents/${id}/status`, { status }),
  warehouseHandoffs: (params?: Record<string, unknown>) => http.get(`${BASE}/warehouse-handoffs`, { params }),
  warehouseHandoff: (id: number | string) => http.get(`${BASE}/warehouse-handoffs/${id}`),
  createWarehouseHandoff: (payload: Payload) => http.post(`${BASE}/warehouse-handoffs`, payload),
  transitionWarehouseHandoff: (id: number | string, payload: Payload) => http.post(`${BASE}/warehouse-handoffs/${id}/transition`, payload),
  resolveCargoDiscrepancy: (id: number | string, discrepancyId: number | string, payload: Payload) =>
    http.post(`${BASE}/warehouse-handoffs/${id}/discrepancies/${discrepancyId}/resolve`, payload),
  financializeWarehouseHandoff: (id: number | string, payload: Payload) => http.post(`${BASE}/warehouse-handoffs/${id}/financialize`, payload),
  completeWarehouseHandoff: (id: number | string, lines: Array<Record<string, unknown>>, signedBy?: string | null) =>
    http.post(`${BASE}/warehouse-handoffs/${id}/complete`, { lines, signed_by_name: signedBy || undefined }),
  recordWarehouseGate: (id: number | string, payload: Payload) => http.post(`${BASE}/warehouse-handoffs/${id}/gate`, payload),
  createWarehouseReceipt: (id: number | string) => http.post(`${BASE}/warehouse-handoffs/${id}/receipt`),
  uploadHandoffLinePhoto: (id: number | string, lineId: number | string, file: File) => {
    const body = new FormData();
    body.append("photo", file);
    return http.post(`${BASE}/warehouse-handoffs/${id}/lines/${lineId}/photo`, body);
  },
  handoffLinePhoto: (id: number | string, lineId: number | string) =>
    http.get(`${BASE}/warehouse-handoffs/${id}/lines/${lineId}/photo`, { responseType: "blob" }),
  jobFinanceReferences: () => http.get(`${BASE}/job-finance/references`),
  jobFinance: (id: number | string) => http.get(`${BASE}/jobs/${id}/finance`),
  financialDashboard: (params?: Record<string, unknown>) => http.get(`${BASE}/financial-dashboard`, { params }),
  financialReport: (report: string, params?: Record<string, unknown>) => http.get(`${BASE}/financial-reports/${report}`, { params }),
  financialReportExport: (report: string, params?: Record<string, unknown>) => http.get(`${BASE}/financial-reports/${report}/export`, { params, responseType: "blob" }),
  createJobCharge: (id: number | string, payload: Payload) => http.post(`${BASE}/jobs/${id}/charges`, payload),
  transitionJobCharge: (jobId: number | string, chargeId: number | string, status: string) => http.post(`${BASE}/jobs/${jobId}/charges/${chargeId}/status`, { status }),
  createJobCost: (id: number | string, payload: Payload) => http.post(`${BASE}/jobs/${id}/costs`, payload),
  approveJobCost: (jobId: number | string, costId: number | string) => http.post(`${BASE}/jobs/${jobId}/costs/${costId}/approve`),
  recordActualJobCost: (jobId: number | string, costId: number | string, payload: Payload) => http.post(`${BASE}/jobs/${jobId}/costs/${costId}/actual`, payload),
  creditNotes: (requestId: number) => http.get(`${BASE}/billing-requests/${requestId}/credit-notes`),
  createCreditNote: (requestId: number, payload: Payload) => http.post(`${BASE}/billing-requests/${requestId}/credit-notes`, payload),
  createBillingRequest: (id: number | string, payload: Payload) => http.post(`${BASE}/jobs/${id}/billing-requests`, payload),
  approveBillingRequest: (jobId: number | string, requestId: number | string) => http.post(`${BASE}/jobs/${jobId}/billing-requests/${requestId}/approve`),
  postBillingRequest: (jobId: number | string, requestId: number | string) => http.post(`${BASE}/jobs/${jobId}/billing-requests/${requestId}/post`),
  createVendorBillRequest: (id: number | string, payload: Payload) => http.post(`${BASE}/jobs/${id}/vendor-bill-requests`, payload),
  approveVendorBillRequest: (jobId: number | string, requestId: number | string) => http.post(`${BASE}/jobs/${jobId}/vendor-bill-requests/${requestId}/approve`),
  postVendorBillRequest: (jobId: number | string, requestId: number | string) => http.post(`${BASE}/jobs/${jobId}/vendor-bill-requests/${requestId}/post`),
  createAccrual: (id: number | string, payload: Payload) => http.post(`${BASE}/jobs/${id}/accruals`, payload),
  approveAccrual: (jobId: number | string, accrualId: number | string) => http.post(`${BASE}/jobs/${jobId}/accruals/${accrualId}/approve`),
  postAccrual: (jobId: number | string, accrualId: number | string) => http.post(`${BASE}/jobs/${jobId}/accruals/${accrualId}/post`),
  reverseAccrual: (jobId: number | string, accrualId: number | string, vendorBillRequestId?: number) => http.post(`${BASE}/jobs/${jobId}/accruals/${accrualId}/reverse`, { vendor_bill_request_id: vendorBillRequestId }),
  financialCloseReadiness: (id: number | string) => http.get(`${BASE}/jobs/${id}/financial-close/readiness`),
  closeJobFinancials: (id: number | string, payload: Payload) => http.post(`${BASE}/jobs/${id}/financial-close`, payload),
  reopenJobFinancials: (id: number | string, reason: string) => http.post(`${BASE}/jobs/${id}/financial-reopen`, { reason }),
  controlTower: (params?: Record<string, unknown>) => http.get(`${BASE}/control-tower`, { params }),
  commandCenter: () => http.get(`${BASE}/command-center`),
  operationalReport: (report: string, params?: Record<string, unknown>) => http.get(`${BASE}/operational-reports/${report}`, { params }),
  operationalReportExport: (report: string, params?: Record<string, unknown>) => http.get(`${BASE}/operational-reports/${report}/export`, { params, responseType: "blob" }),
  trackingWorkspace: (id: number | string) => http.get(`${BASE}/jobs/${id}/tracking`),
  recordTrackingEvent: (id: number | string, payload: Payload) => http.post(`${BASE}/jobs/${id}/tracking-events`, payload),
  correctTrackingEvent: (jobId: number | string, eventId: number | string, payload: Payload) => http.post(`${BASE}/jobs/${jobId}/tracking-events/${eventId}/corrections`, payload),
  syncMilestones: (id: number | string) => http.post(`${BASE}/jobs/${id}/milestones/sync`),
  completeMilestone: (jobId: number | string, milestoneId: number | string, payload: Payload) => http.post(`${BASE}/jobs/${jobId}/milestones/${milestoneId}/complete`, payload),
  recordEta: (id: number | string, payload: Payload) => http.post(`${BASE}/jobs/${id}/eta`, payload),
  exceptions: (params?: Record<string, unknown>) => http.get(`${BASE}/exceptions`, { params }),
  exception: (id: number | string) => http.get(`${BASE}/exceptions/${id}`),
  createException: (payload: Payload) => http.post(`${BASE}/exceptions`, payload),
  transitionException: (id: number | string, payload: Payload) => http.post(`${BASE}/exceptions/${id}/transition`, payload),
  assignException: (id: number | string, employeeId: number | null) => http.post(`${BASE}/exceptions/${id}/assign`, { responsible_employee_id: employeeId }),
  commentOnException: (id: number | string, comment: string) => http.post(`${BASE}/exceptions/${id}/comments`, { comment }),
  trackingSettings: () => http.get(`${BASE}/tracking-settings`),
  updateTrackingSettings: (payload: Payload) => http.put(`${BASE}/tracking-settings`, payload),
  integrationProviders: () => http.get(`${BASE}/integrations/providers`),
  integrations: () => http.get(`${BASE}/integrations`),
  integrationEvents: (params?: Record<string, unknown>) => http.get(`${BASE}/integration-events`, { params }),
  testIntegration: (id: number | string) => http.post(`${BASE}/integrations/${id}/test`),
  pollIntegration: (id: number | string) => http.post(`${BASE}/integrations/${id}/poll`),
  replayIntegrationEvent: (id: number | string) => http.post(`${BASE}/integration-events/${id}/replay`),
  sla: () => http.get(`${BASE}/sla`),
  predictionLab: () => http.get(`${BASE}/prediction-lab`),
  evaluatePrediction: (payload: Payload) => http.post(`${BASE}/prediction-lab/evaluate`, payload),
  transportModes: () => http.get(`${BASE}/transport-modes`),
  advancedAnalytics: (params?: Record<string, unknown>) => http.get(`${BASE}/advanced-analytics`, { params }),
  automationRules: () => http.get(`${BASE}/automation-rules`),
  runAutomation: () => http.post(`${BASE}/automation-rules/run`),
  createAutomationRule: (payload: Payload) => http.post(`${BASE}/automation-rules`, payload),
  updateAutomationRule: (id: number | string, payload: Payload) => http.patch(`${BASE}/automation-rules/${id}`, payload),
  createSlaPolicy: (payload: Payload) => http.post(`${BASE}/sla/policies`, payload),
  updateSlaPolicy: (id: number | string, payload: Payload) => http.patch(`${BASE}/sla/policies/${id}`, payload),
  publishSlaPolicy: (id: number | string, payload: Payload) => http.post(`${BASE}/sla/policies/${id}/publish`, payload),
  // Secrets must never be written to the offline retry queue (browser storage), so these two calls opt out of it.
  createIntegration: (payload: Payload) => http.post(`${BASE}/integrations`, payload, { headers: { "x-skip-offline-queue": "1" } }),
  updateIntegration: (id: number | string, payload: Payload) => http.patch(`${BASE}/integrations/${id}`, payload),
  rotateIntegrationCredentials: (id: number | string, payload: Payload) => http.post(`${BASE}/integrations/${id}/credentials`, payload, { headers: { "x-skip-offline-queue": "1" } }),
  integrationReferences: (id: number | string) => http.get(`${BASE}/integrations/${id}/references`),
  mapIntegrationReference: (id: number | string, payload: Payload) => http.post(`${BASE}/integrations/${id}/references`, payload),
  unmapIntegrationReference: (id: number | string, referenceId: number | string) => http.delete(`${BASE}/integrations/${id}/references/${referenceId}`),
  claimException: (id: number | string, payload: Payload) => http.patch(`${BASE}/exceptions/${id}/claim`, payload),
  notifyExceptionCustomer: (id: number | string, payload: Payload) => http.post(`${BASE}/exceptions/${id}/notify-customer`, payload),
  customerPortalJobs: () => http.get(`${BASE}/portal/customer/jobs`),
  customerPortalJob: (id: number | string) => http.get(`${BASE}/portal/customer/jobs/${id}`),
  customerPortalDocument: (jobId: number | string, documentId: number | string, versionId: number | string) =>
    http.get(`${BASE}/portal/customer/jobs/${jobId}/documents/${documentId}/versions/${versionId}/download`, { responseType: "blob" }),
  partnerPortalJobs: () => http.get(`${BASE}/portal/partner/jobs`),
  partnerPortalJob: (id: number | string) => http.get(`${BASE}/portal/partner/jobs/${id}`),
  submitPartnerEvent: (id: number | string, payload: Payload) => http.post(`${BASE}/portal/partner/jobs/${id}/events`, payload),
  quotationShares: (id: number | string, revisionId: number | string) => http.get(`${BASE}/quotations/${id}/revisions/${revisionId}/shares`),
  createQuotationShare: (id: number | string, revisionId: number | string, payload: Payload) => http.post(`${BASE}/quotations/${id}/revisions/${revisionId}/shares`, payload),
  revokeQuotationShare: (shareId: number | string) => http.post(`${BASE}/quotation-shares/${shareId}/revoke`),
  publicQuotation: (token: string) => http.get(`${BASE}/public/quotations/${encodeURIComponent(token)}`),
  respondPublicQuotation: (token: string, payload: Payload) => http.post(`${BASE}/public/quotations/${encodeURIComponent(token)}/respond`, payload),
  bookingCarrierLinks: (bookingId: number | string) => http.get(`${BASE}/bookings/${bookingId}/carrier-links`),
  applyCarrierLink: (linkId: number | string) => http.post(`${BASE}/carrier-links/${linkId}/apply`),
  revokeCarrierLink: (linkId: number | string) => http.post(`${BASE}/carrier-links/${linkId}/revoke`),
  publicBookingRequest: (token: string) => http.get(`${BASE}/public/booking-requests/${encodeURIComponent(token)}`),
  respondPublicBookingRequest: (token: string, payload: Payload) => http.post(`${BASE}/public/booking-requests/${encodeURIComponent(token)}/respond`, payload),
  publicTracking: (token: string) => http.get(`${BASE}/public/track/${encodeURIComponent(token)}`),
};
