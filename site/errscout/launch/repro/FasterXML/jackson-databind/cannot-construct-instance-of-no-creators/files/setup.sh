# Downloads the libraries into lib/ in this folder.
mvn -q -Dmaven.repo.local="$PWD/.m2" dependency:copy-dependencies -DoutputDirectory=lib
