# Claude instructions

## Keep both server sides in step

This renderer reads props built by a server package that exists twice: `tranquil-tools/laravel-table-builder` (PHP) and `laravel-table-builder-rust` (Laravel Rust).

- A change here that needs new props or new server behaviour needs that change in the PHP package and in its Laravel Rust port, each as its own merge request.
- Release bottom-up: the server packages first, then this renderer.
