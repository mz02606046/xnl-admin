import type { FormRules } from "element-plus";

export const loginRules: FormRules = {
  username: [
    {
      required: true,
      whitespace: true,
      message: "请输入账号",
      trigger: "blur"
    },
    { max: 64, message: "账号长度不能超过64位", trigger: "blur" }
  ],
  password: [
    {
      required: true,
      whitespace: true,
      message: "请输入密码",
      trigger: "blur"
    },
    { max: 64, message: "密码长度不能超过64位", trigger: "blur" }
  ],
  oldPassword: [
    {
      required: true,
      whitespace: true,
      message: "请输入原密码",
      trigger: "blur"
    },
    { max: 64, message: "原密码长度不能超过64位", trigger: "blur" }
  ],
  newPassword: [
    {
      required: true,
      whitespace: true,
      message: "请输入新密码",
      trigger: "blur"
    },
    { min: 8, max: 20, message: "新密码长度应为8–20位", trigger: "blur" }
  ]
};
