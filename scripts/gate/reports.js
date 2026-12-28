// Placeholder: report publishing for members is not part of the public repository.
module.exports = {
  publishStatuses: () => new Map(),
  setPublished: () => {
    throw Object.assign(new Error("Publishing is not included in this repository."), { status: 501 });
  },
  forget: () => {},
};
