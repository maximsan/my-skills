# The image the push checks run every test in. node:26 is Debian, whose newest git is 2.47; the global git hooks in
# dotfiles/ need git 2.54 or later, which Alpine's package source has.
FROM node:26-alpine
RUN apk add --no-cache git
