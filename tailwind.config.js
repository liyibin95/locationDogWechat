/** TailwindCSS 只生成 WXML/WXSS 中真正用到的工具类；关闭 preflight 以兼容 WXSS。 */
module.exports = {
  content: ['./src/**/*.{wxml,js,json}'],
  corePlugins: {
    preflight: false,
    space: false,
    divideWidth: false,
    divideColor: false,
    divideStyle: false,
    divideOpacity: false,
  },
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#fff5ed',
          100: '#ffe8d4',
          200: '#ffcda8',
          400: '#ff9d5c',
          500: '#ff7a33',
          600: '#ed5f14',
          700: '#c44a0e',
        },
        ink: {
          400: '#8b93a7',
          500: '#626b80',
          700: '#2b3145',
          900: '#151a2b',
        },
      },
      borderRadius: {
        card: '28rpx',
      },
    },
  },
  plugins: [],
}
