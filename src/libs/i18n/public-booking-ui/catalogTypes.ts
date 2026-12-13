/**
 * Shape of all public booking / profile funnel UI strings (not owner-authored content).
 * Add a locale by implementing this type in `catalogs/<code>.ts` and registering it in `catalogs/registry.ts`.
 */
export type PublicBookingUi = {
  nav: {
    backToDateTime: string;
    backToYourDetails: string;
    backToCustomerDetails: string;
    backToAddress: string;
    backToVehicle: string;
    backToDetails: string;
    backToReview: string;
    backToProfile: string;
    backToService: string;
    backToOptions: string;
    backToAddOns: string;
    backToServices: string;
    backToBookings: string;
    backToDashboard: string;
    backToAppointmentType: string;
  };
  common: {
    back: string;
    continue: string;
    close: string;
    select: string;
    summary: string;
    total: string;
    deposit: string;
    depositPercentOfTotal: (pct: number) => string;
    dueNow: string;
    remaining: string;
    bookingTotal: string;
    /** Shown under booking total when a sale/promo discount applies. */
    youSave: (amount: string) => string;
    service: string;
    addOns: string;
    date: string;
    time: string;
    duration: string;
    vehicle: string;
    pet: string;
    notes: string;
    contact: string;
    address: string;
    dateAndTime: string;
    schedule: string;
    customer: string;
    subtotal: string;
    /** `Tax (8.25%)` — rate label already includes the percent sign. */
    salesTax: (rate: string) => string;
    visitTotal: string;
    /** Request review and request-sent screen. Includes tax when tax is on. */
    estimatedTotal: string;
    /** Summary row when customer email was left blank */
    emailNotProvided: string;
  };
  serviceDetails: {
    startingAt: string;
    choosePricingOption: string;
    optionalAddOns: string;
    dateAndTime: string;
    continue: string;
    backToOptions: string;
    backToProfile: string;
    backToServices: string;
    /** Expand collapsed service description on options / add-ons steps. */
    seeDescription: string;
    hideDescription: string;
  };
  /** Slim 4-stage progress indicator shown across the public booking funnel. */
  stepTracker: {
    service: string;
    time: string;
    details: string;
    confirm: string;
  };
  /** "First available" quick-pick card shown above the full calendar. */
  quickSchedule: {
    nextAvailableLabel: string;
    bookThisTime: string;
    chooseDifferentTime: string;
    backToFirstAvailable: string;
  };
  bookPicker: {
    noServicesOwnerTitle: string;
    noServicesPublicTitle: string;
    noServicesOwnerBody: string;
    noServicesPublicBody: string;
    createAppointmentTitle: string;
    bookWithTitle: (businessName: string) => string;
    createAppointmentSubtitle: string;
    bookWithSubtitle: string;
    chooseAppointmentTypeSubtitle: string;
    appointmentTypeAriaLabel: string;
    fromServicesTitle: string;
    fromServicesDescription: string;
    customJobTitle: string;
    customJobSubtitle: string;
    customJobRowDescription: string;
    customJobNameLabel: string;
    customJobNamePlaceholder: string;
    customJobPriceLabel: string;
    customJobPricePlaceholder: string;
    customJobDurationLabel: string;
    customJobDurationPlaceholder: string;
    customJobNotesLabel: string;
    customJobNotesPlaceholder: string;
    /** When the visit cart already has jobs and the customer is adding another. */
    addingToBookingSubtitle: (count: number) => string;
    /** Compact cart card heading while adding another service. */
    yourBookingTitle: (count: number) => string;
    /** Hint under the cart card. */
    addingAnotherHint: string;
    /** Escape hatch while adding another service — returns to the visit without adding. */
    cancelAddService: string;
    continueToSchedule: string;
    /** Expand/collapse service description on the picker row. */
    seeDescription: string;
    hideDescription: string;
    /** Unfinished visit found in this tab — explicit resume, never silent. */
    unfinishedBookingTitle: string;
    unfinishedBookingBody: (count: number) => string;
    continueUnfinishedBooking: string;
    startOverBooking: string;
  };
  multiJob: {
    yourServices: string;
    jobLabel: (n: number) => string;
    remove: string;
    addAnotherService: string;
    addAnotherVehicle: string;
    visitSummary: (count: number) => string;
    vehiclePerService: string;
    petPerService: string;
    maxJobsReached: string;
    /** Toast when Continue is blocked because a job is missing vehicle details. */
    vehicleRequiredToast: string;
    vehicleRequiredToastForJob: (serviceName: string) => string;
    petRequiredToast: string;
    petRequiredToastForJob: (serviceName: string) => string;
    /** Toast when add-another hits the visit job cap. */
    maxJobsReachedToast: string;
    couldNotAddServiceToast: string;
    /** Shown when adding jobs made the saved start time no longer fit that day. */
    retimingRequired: string;
  };
  notAccepting: {
    title: string;
    body: string;
    ownerFreeCapTitle: string;
    ownerFreeCapBody: (limit: number) => string;
    ownerBookingsOffTitle: string;
    ownerBookingsOffBody: string;
    ownerBackToBookings: string;
    ownerUpgradeCta: string;
  };
  calendar: {
    chooseTime: string;
    selectDateHint: string;
    noSlotsHint: string;
    reviewBooking: string;
    reviewBookingCta: string;
    /** Short opt-in label beside the checkbox (transactional SMS). */
    notificationsConsentCheckboxLabel: string;
    /** TCPA / carrier fine print under the checkbox. Takes businessName. */
    notificationsConsentFinePrint: (businessName: string) => string;
    /** Inline linked text to `/privacy` after consent copy. */
    notificationsSmsFinePrintLinkLabel: string;
    /** Inline linked text to `/terms` after the privacy link. */
    notificationsSmsTermsLinkLabel: string;
    policyHeading: string;
    policyConsentCheckboxLabel: string;
    policyReviewLead: string;
    policyLinkLabel: string;
    policyConsentRequired: string;
    continueToPayment: string;
    confirmBooking: string;
    /** Final public CTA when the business requires approval. */
    requestAppointment: string;
    /** Shown above that CTA so the customer knows approval comes first. */
    requestAppointmentNote: (businessName: string) => string;
    /** Busy label for that same CTA. */
    requestingAppointment: string;
    chooseHowToPay: string;
    paymentHeading: string;
    howDoYouWantToPay: string;
    payWithCard: string;
    payWithCardDescFull: string;
    payWithCardDescDeposit: string;
    payInPerson: string;
    payInPersonDescNoDeposit: string;
    payInPersonDescDeposit: string;
    payInPersonNoteNoDeposit: string;
    payInPersonNoteDeposit: string;
    payInAppNoteDeposit: string;
    payInAppNoteFull: string;
    payNotSetupNote: string;
    stripeLeaveNotice: string;
    confirmingPaymentAria: string;
    confirmingPaymentText: string;
    onlinePaymentUnavailable: string;
    invalidPaymentAmount: string;
    paymentFinalizeWait: string;
    goingToCheckout: string;
    confirmingBooking: string;
    payAmount: (amount: string) => string;
    payDepositAmount: (amount: string) => string;
    /** When appointment date qualifies for the business's active sale. */
    saleApplies: (saleName: string, discountLabel: string) => string;
    promoCodeHeading: string;
    promoCodePlaceholder: string;
    promoCodeApply: string;
    promoCodeApplying: string;
    promoCodeRemove: string;
    promoCodeApplied: (code: string) => string;
    promoCodeInvalid: string;
    promoCodeInactive: string;
    promoCodeScheduled: string;
    promoCodeExpired: string;
    promoCodeAlreadyUsed: string;
    promoCodeIdentityRequired: string;
    promoCodeUnavailable: string;
    depositPercentLead: (businessName: string, pct: number) => string;
    depositFixedLead: (businessName: string, amount: string) => string;
    payInFullLead: (businessName: string) => string;
    payInPersonLead: (businessName: string) => string;
    paymentNotSetupLead: (businessName: string) => string;
  };
  serviceLocation: {
    chooseHeading: string;
    chooseSubtitle: string;
    mobileOption: string;
    mobileOptionDesc: string;
    shopOption: string;
    shopOptionDesc: string;
    shopVisitAddressLabel: string;
    shopAddressIncomplete: string;
    backToServiceChoice: string;
    backToShopLocation: string;
    ownerChooseHeading: string;
    ownerChooseSubtitle: string;
    ownerMobileOption: string;
    ownerMobileOptionDesc: string;
    ownerShopOption: string;
    ownerShopOptionDesc: string;
  };
  customerForm: {
    yourDetails: string;
    customerDetails: string;
    serviceAddress: string;
    vehicle: string;
    optionalVehicleDetails: string;
    pet: string;
    optionalPetDetails: string;
    petName: string;
    petNamePlaceholder: string;
    petSpecies: string;
    petSpeciesPlaceholder: string;
    petBreed: string;
    petBreedPlaceholder: string;
    petSize: string;
    petSizePlaceholder: string;
    speciesDog: string;
    speciesCat: string;
    sizeSmall: string;
    sizeMedium: string;
    sizeLarge: string;
    sizeXl: string;
    errPetName: string;
    errPetSpecies: string;
    errPetBreed: string;
    errPetSize: string;
    /** Returning customer: chips of previously saved vehicles. */
    savedVehiclesTitle: string;
    savedVehiclesLoading: string;
    savedVehiclesHint: string;
    fullName: string;
    email: string;
    phone: string;
    streetAddress: string;
    unitApt: string;
    city: string;
    state: string;
    zip: string;
    year: string;
    make: string;
    model: string;
    notesOptional: string;
    notesPlaceholder: string;
    errFullName: string;
    errEmail: string;
    errPhone: string;
    errStreet: string;
    errCity: string;
    errState: string;
    errZip: string;
    errZipInvalid: string;
    errVehicleYear: string;
    errVehicleYearInvalid: string;
    errVehicleMake: string;
    errVehicleModel: string;
    /** Label when owner books without requiring customer email */
    emailOptional: string;
    noEmailConfirmationNotice: string;
    smsComingSoon: string;
    errEmailInvalid: string;
    errValueTooLong: string;
  };
  bookingSuccess: {
    /** Public customer confirmation title. */
    title: string;
    /** Owner manual booking confirmation title. */
    titleOwner: string;
    subtitleOwner: string;
    /** Owner booked successfully but customer had no email (no confirmation sent) */
    subtitleOwnerNoCustomerEmail: string;
    subtitleCustomer: (businessName: string) => string;
    /** Public booking confirmed without customer email (no confirmation sent) */
    subtitleCustomerNoEmail: (businessName: string) => string;
    cardHeaderOwner: string;
    cardHeaderCustomer: string;
    /** Public customer title when the business must approve the appointment. */
    requestTitle: string;
    requestSubtitleCustomer: (businessName: string) => string;
    requestSubtitleCustomerNoEmail: (businessName: string) => string;
    requestCardHeader: string;
    ownerPaymentNote: string;
    goToBookings: string;
    backToProfile: string;
  };
  bookingPaymentSuccess: {
    paidFullTitle: string;
    depositTitle: string;
    heroPaidFull: (businessName: string) => string;
    heroDeposit: (businessName: string) => string;
    cardHeader: string;
    serviceLinkPayment: string;
    paidNow: string;
    remaining: string;
    confirmationNote: string;
    backToProfile: string;
  };
  serviceCard: {
    startingAt: string;
    seeMore: string;
    seeLess: string;
    contactForQuote: string;
    /** Public booking-link card action. */
    book: string;
  };
  /** Customer subscription plans on the public booking link. */
  subscriptions: {
    subscriptionsTab: string;
    subscribeCta: string;
    popularBadge: string;
    contactForPrice: string;
    cadencePickerLabel: string;
    cadencePickerAriaLabel: string;
    /** Modal after Subscribe — plan summary + how it works + first visit. */
    detailsModalTitle: string;
    closeDetailsAriaLabel: string;
    howItWorksTitle: string;
    howItWorksSteps: readonly [
      { title: string; body: string },
      { title: string; body: string },
      { title: string; body: string },
      { title: string; body: string },
    ];
    howItWorksContinueCta: string;
    /** Shown after how it works when the plan has more than one price. */
    choosePriceTitle: string;
    choosePriceHint: string;
    choosePriceRequired: string;
    contactTitle: string;
    contactHint: string;
    contactContinueCta: string;
    contactIncomplete: string;
    serviceDetailsTitle: string;
    serviceDetailsHint: string;
    serviceDetailsContinueCta: string;
    serviceDetailsIncomplete: string;
    usingSavedDetails: string;
    /** Period rebook: vehicle is on the membership and cannot be edited. */
    vehicleLockedNote: string;
    vehicleLockedEmpty: string;
    firstVisitTitle: string;
    firstVisitHint: string;
    firstVisitRequired: string;
    firstVisitTimeTitle: string;
    firstVisitTimeRequired: string;
    firstVisitNoSlots: string;
    reviewTitle: string;
    /** Date row on the subscribe review. The visit itself is not a charge. */
    reviewFirstVisitLabel: string;
    /** Shop-only review card. Tells the customer they go to the business. */
    reviewLocationLabel: string;
    reviewShopLocationHint: string;
    /** Service details when the visit is at the shop and no address is collected. */
    serviceDetailsHintShop: string;
    /** Back link on `/{slug}/subscribe`. */
    subscribePageBackLabel: string;
    subscribeStepBackLabel: string;
    continueToCheckoutCta: string;
    checkoutComingSoon: string;
    checkoutStartFailed: string;
    alreadySubscribed: string;
    checkoutReturnSuccess: string;
    checkoutReturnCancel: string;
    plansLoadError: string;
    plansRetry: string;
    plansLoadingAriaLabel: string;
    successTitle: string;
    successSubtitle: string;
    successSubtitleWithBusiness: (businessName: string) => string;
    successDoneCta: string;
    /** Footer link under plan cards — open manage flow. */
    manageLinkCta: string;
    manageModalTitle: string;
    manageModalDescription: string;
    manageEmailLabel: string;
    manageEmailPlaceholder: string;
    manageSendLinkCta: string;
    manageEmailRequired: string;
    manageSendSuccess: string;
    manageSendFailed: string;
    manageRateLimited: string;
    /** Public `/{slug}/membership/visit` — next period self-serve booking. */
    periodVisitTitle: string;
    periodVisitHint: (planName: string) => string;
    periodVisitDetailsHint: string;
    periodVisitDetailsHintShop: string;
    periodVisitUsingSavedDetails: string;
    periodVisitAddressIncomplete: string;
    periodVisitTimeTitle: string;
    periodVisitDateRequired: string;
    periodVisitDateOutOfPeriod: string;
    periodVisitCalendarSubtitle: string;
    periodVisitTimeRequired: string;
    periodVisitNoSlots: string;
    periodVisitConfirmCta: string;
    periodVisitBookFailed: string;
    periodVisitBookSuccess: string;
    periodVisitScheduledTitle: string;
    periodVisitScheduledBody: (planName: string, when: string) => string;
    periodVisitCompletedTitle: string;
    periodVisitCompletedBody: (planName: string, when: string) => string;
    periodVisitInactiveTitle: string;
    periodVisitInactiveBody: string;
    /** Short price suffix, e.g. "/mo". */
    cadenceSuffix: {
      week: string;
      weeks: (count: number) => string;
      month: string;
      months: (count: number) => string;
      year: string;
      years: (count: number) => string;
    };
    /** Cadence picker labels, e.g. "Every 2 weeks". */
    cadenceLabel: {
      weekly: string;
      everyWeeks: (count: number) => string;
      monthly: string;
      everyMonths: (count: number) => string;
      yearly: string;
      everyYears: (count: number) => string;
    };
  };
  profile: {
    requestQuote: string;
    contactPhoneCta: string;
    quotePageSubtitle: (businessName: string) => string;
    /** Public profile preview tabs (same view as embedded “back to profile” from booking). */
    servicesTab: string;
    galleryTab: string;
    galleryEmptyTitle: string;
    galleryEmptyDescription: string;
    workPhotoAlt: (
      businessName: string,
      index: number,
      total: number
    ) => string;
    lightboxClose: string;
    lightboxPrevious: string;
    lightboxNext: string;
    lightboxPhotoPosition: (current: number, total: number) => string;
    bioTab: string;
    reviewsTab: string;
    noBioYet: string;
    specialtiesAriaLabel: string;
    socialMediaAriaLabel: string;
    bookingPolicyLabel: string;
    viewBookingPolicy: (businessName: string) => string;
    /** Public profile: free cap — clarify bookings are paused via ServiceLink only. */
    notTakingBookingsRightNow: string;
    reviewCountLabel: (count: number) => string;
    ratingAriaLabel: (average: string) => string;
    reviewsSectionTitle: string;
    googleReviewsSectionTitle: string;
    reviewsShowingSample: string;
    reviewsLoadError: string;
    reviewsLoadMore: string;
    reviewsLoadMoreError: string;
    reviewsRetry: string;
    reviewsLoadingAriaLabel: string;
    galleryLoadError: string;
    galleryRetry: string;
    galleryLoadingAriaLabel: string;
    /** Public profile: uncategorized services tab label. */
    serviceCategoryOther: string;
    /** Public profile: category filter tablist label. */
    serviceCategoriesAriaLabel: string;
    /** Public profile: empty state when a category has no services. */
    noServicesInCategory: string;
    /** Public profile: active sale announcement badge. */
    saleBannerBadge: string;
    /** Suffix under the large discount number on the ticket. */
    saleBannerOffLabel: string;
    /** Supporting line under dates, e.g. "Get 30% off when you book". */
    saleBannerWhenYouBook: (discount: string) => string;
    /** Public profile: when sale has no end date. */
    saleBannerLimitedTime: string;
    saleBannerDates: {
      validPrefix: string;
      throughPrefix: string;
      dateRange: (start: string, end: string) => string;
      through: (date: string) => string;
      fromThrough: (start: string, end: string) => string;
    };
    saleBannerAriaLabel: (saleName: string, discount: string) => string;
    /** Public profile: scrolling top banner (e.g. "Summer Sale, 35% off"). */
    saleMarqueeAnnouncement: (
      saleName: string,
      discountMain: string,
      offLabel: string
    ) => string;
  };
  quoteForm: {
    quoteDetails: string;
    whenOptional: string;
    whenLabel: string;
    whenPlaceholder: string;
    detailsLabel: string;
    successDetailsLabel: string;
    detailsPlaceholder: string;
    addAnotherVehicle: string;
    secondVehicle: string;
    removeVehicle: string;
    reviewTitle: string;
    reviewSubtitle: string;
    reviewRequest: string;
    backToRequest: string;
    edit: string;
    submitRequest: string;
    successTitle: string;
    successSubtitle: (businessName: string) => string;
    successCardHeader: string;
    successBack: string;
    timelineAsap: string;
    timelineThisWeek: string;
    timelineNextTwoWeeks: string;
    timelineThisMonth: string;
    timelineFlexible: string;
    errName: string;
    errEmail: string;
    errPhone: string;
    errDetails: string;
    errVehicleYear: string;
    errVehicleMake: string;
    errVehicleModel: string;
    submitErrorGeneric: string;
  };
  /** Public booking v2 — set up one service before it joins the visit. */
  bookingV2: {
    servicesStep: string;
    stepOf: (current: number, total: number) => string;
    backToProfile: string;
    readMore: string;
    showLess: string;
    pricingOptions: string;
    addOns: string;
    optional: string;
    yourVehicle: string;
    yourPet: string;
    vehicleHelper: string;
    year: string;
    make: string;
    model: string;
    viewDescription: string;
    hideDescription: string;
    addToBooking: string;
    saveChanges: string;
    addAService: string;
    percentOff: (percent: number) => string;
    amountOff: (amount: string) => string;
    back: string;
    yourBooking: string;
    yourBookingSubtitle: string;
    yourBookingSubtitlePlace: string;
    edit: string;
    remove: string;
    addAnotherService: string;
    addAnotherServiceHint: string;
    whereShouldWeDoIt: string;
    weComeToYou: string;
    atYourHomeOrWork: string;
    atOurShop: string;
    pickATime: string;
    dateTimeStep: string;
    soonestAvailable: string;
    orPickAnotherDay: string;
    morning: string;
    afternoon: string;
    evening: string;
    continue: string;
    serviceCount: (count: number) => string;
    noOpenTimes: string;
    previousMonth: string;
    nextMonth: string;
    yourDetails: string;
    detailsRequiredHint: string;
    contact: string;
    phone: string;
    phonePlaceholder: string;
    fullName: string;
    namePlaceholder: string;
    emailOptional: string;
    emailPlaceholder: string;
    detailsPhoneHint: string;
    serviceAddress: string;
    streetAddress: string;
    streetPlaceholder: string;
    unitOptional: string;
    unitPlaceholder: string;
    city: string;
    cityPlaceholder: string;
    state: string;
    statePlaceholder: string;
    zip: string;
    zipPlaceholder: string;
    noteForUs: string;
    reviewAndPay: string;
    price: string;
    subtotal: string;
    havePromoCode: string;
    total: string;
    howToPay: string;
    payNow: string;
    payNowHint: string;
    payInPerson: string;
    payAtAppointment: string;
    payWithCard: (amount: string) => string;
    depositPercentNote: (businessName: string, percent: number) => string;
    depositFixedNote: (businessName: string, amount: string) => string;
    secureStripe: string;
    confirmBooking: string;
    submittingAppointment: string;
    openingCheckout: string;
    requestingAppointment: string;
    notePlaceholder: string;
    percentOffApplied: (percent: number) => string;
    amountOffApplied: (amount: string) => string;
    emptyBooking: string;
    bookedTitle: string;
    textedConfirmation: string;
    emailedConfirmation: string;
    textedAndEmailedConfirmation: string;
    aboutDuration: (duration: string) => string;
    addOnCount: (count: number) => string;
    paid: string;
    depositPaid: string;
    addToCalendar: string;
    text: string;
    call: string;
    changeInText: string;
    backToBusiness: (businessName: string) => string;
  };
};
