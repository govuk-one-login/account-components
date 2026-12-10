export const paths = {
  requestObjectGenerator: "/generate-request-object",
  requestObjectCreator: "/",
  clientJwks: "/:client/.well-known/jwks.json",
  clientCallback: "/:client/callback",
  accountManagementApi: {
    deleteAccount: "/account-management-api/v1/accounts/:publicSubjectId",
  },
  accountDataApi: {
    getPasskeys:
      "/account-data-api/accounts/:publicSubjectId/authenticators/passkeys",
    createPasskey:
      "/account-data-api/accounts/:publicSubjectId/authenticators/passkeys",
    verifyPassword:
      "/account-data-api/accounts/:publicSubjectId/authenticators/password/verify",
  },
  accountInterventionsServiceApi: {
    getUserAisStatus: "/account-interventions-service-api/ais/:commonSubjectId",
  },
  internalApi: {
    generateOTP: "/internal-api/generate-otp/:publicSubjectId",
    checkOTP: "/internal-api/check-otp/:publicSubjectId",
    checkPassword: "/internal-api/check-password/:publicSubjectId",
    lockouts: "/internal-api/lockouts/:publicSubjectId",
  },
} as const;
