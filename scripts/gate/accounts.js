// Placeholder: the membership gate is not part of the public repository.
const unavailable = () => {
  throw Object.assign(new Error("Membership is not included in this repository."), { status: 501 });
};

module.exports = {
  listLevels: () => [],
  createLevel: unavailable,
  updateLevel: unavailable,
  deleteLevel: unavailable,
  ownerAccount: () => null,
  setOwnerLevel: unavailable,
  resetOwnerSamples: unavailable,
  listMembers: () => [],
  updateMember: unavailable,
  removeMember: unavailable,
  exportData: () => null,
  exportToDirectory: () => {},
  validateData: (data) => data,
  checkRestore: () => {},
  importData: () => ({ skipped: true, members: 0 }),
  recoveryKey: unavailable,
};
