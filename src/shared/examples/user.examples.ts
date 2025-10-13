const adaPersona = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
};

export const exampleRegisterUserPayload = {
  ...adaPersona,
  password: '2b)VZ1*3h(3T',
} as const;

export { adaPersona as exampleUserPersona };
